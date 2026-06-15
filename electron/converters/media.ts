import ffmpeg from 'fluent-ffmpeg'
import ffmpegPath from 'ffmpeg-static'

// Set the ffmpeg path from ffmpeg-static, adjusting for ASAR unpacking in production
if (ffmpegPath) {
  const resolvedPath = ffmpegPath.replace('app.asar', 'app.asar.unpacked')
  ffmpeg.setFfmpegPath(resolvedPath)
}

// Keep track of active ffmpeg commands for cancellation
const activeCommands = new Map<string, ffmpeg.FfmpegCommand>()

interface MediaConvertOptions {
  audioOnly?: boolean
  bitrate?: string
  fps?: number
  scale?: string // e.g. "1280:-1" or "640:-1" for resizing
}

/**
 * Converts media files (video/audio) using fluent-ffmpeg.
 */
export function convertMedia(
  jobId: string,
  filePath: string,
  outputPath: string,
  targetFormat: string,
  options: MediaConvertOptions = {},
  onProgress?: (p: number) => void
): Promise<void> {
  return new Promise((resolve, reject) => {
    const ext = targetFormat.toLowerCase()
    
    let command = ffmpeg(filePath)
    
    // Store command for cancellation
    activeCommands.set(jobId, command)

    // Handle conversions
    if (options.audioOnly || ['mp3', 'wav', 'ogg', 'flac', 'aac', 'm4a'].includes(ext)) {
      command = command.noVideo()
      if (options.bitrate) {
        command = command.audioBitrate(options.bitrate)
      }
    } else {
      // Video conversions
      if (options.bitrate) {
        command = command.videoBitrate(options.bitrate)
      }
      if (options.fps) {
        command = command.fps(options.fps)
      }
      if (options.scale) {
        command = command.videoFilters(`scale=${options.scale}`)
      }
    }

    // Special handling for GIF output from video
    if (ext === 'gif') {
      // Optimize GIF conversion
      command = command.outputOption('-vf', 'fps=10,scale=480:-1:flags=lanczos,split[s0][s1];[s0]palettegen[p];[s1][p]paletteuse')
    }

    command
      .output(outputPath)
      .on('start', (commandLine) => {
        console.log(`Spawned FFmpeg with command: ${commandLine}`)
        if (onProgress) onProgress(0)
      })
      .on('progress', (progress) => {
        if (progress.percent !== undefined && onProgress) {
          const pct = Math.round(progress.percent)
          onProgress(Math.min(99, Math.max(0, pct)))
        }
      })
      .on('end', () => {
        activeCommands.delete(jobId)
        if (onProgress) onProgress(100)
        resolve()
      })
      .on('error', (err) => {
        activeCommands.delete(jobId)
        // Check if it was canceled
        if (err.message && err.message.includes('ffmpeg was killed with signal SIGKILL')) {
          reject(new Error('Conversion was canceled by user.'))
        } else {
          reject(err)
        }
      })
      .run()
  })
}

/**
 * Cancel a running media conversion job.
 */
export function cancelMediaConvert(jobId: string): boolean {
  const command = activeCommands.get(jobId)
  if (command) {
    command.kill('SIGKILL')
    activeCommands.delete(jobId)
    return true
  }
  return false
}
