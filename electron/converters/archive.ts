import fs from 'node:fs'
import path from 'node:path'
import * as archiverModule from 'archiver'
import unzipper from 'unzipper'

/**
 * Compress files or folders into a ZIP or TAR archive.
 */
export function compressArchive(
  filePaths: string[],
  outputPath: string,
  format: 'zip' | 'tar' = 'zip',
  onProgress?: (p: number) => void
): Promise<void> {
  return new Promise((resolve, reject) => {
    const output = fs.createWriteStream(outputPath)
    const archiverFn = ((archiverModule as any).default || archiverModule) as any
    const archive = archiverFn(format, {
      zlib: { level: 9 } // Maximum compression
    })

    output.on('close', () => {
      if (onProgress) onProgress(100)
      resolve()
    })

    archive.on('warning', (err: any) => {
      if (err.code === 'ENOENT') {
        console.warn(err)
      } else {
        reject(err)
      }
    })

    archive.on('error', (err: any) => {
      reject(err)
    })

    // Track compression progress
    archive.on('progress', (data: any) => {
      if (onProgress && data.entries.total > 0) {
        const pct = Math.round((data.entries.processed / data.entries.total) * 100)
        onProgress(Math.min(99, Math.max(0, pct)))
      }
    })

    archive.pipe(output)

    // Add each file/folder to the archive
    for (const file of filePaths) {
      if (!fs.existsSync(file)) continue
      
      const stats = fs.statSync(file)
      const name = path.basename(file)
      
      if (stats.isDirectory()) {
        archive.directory(file, name)
      } else {
        archive.file(file, { name })
      }
    }

    archive.finalize()
  })
}

/**
 * Extract a ZIP archive to a target directory.
 */
export function extractArchive(
  archivePath: string,
  outputDir: string,
  onProgress?: (p: number) => void
): Promise<void> {
  return new Promise((resolve, reject) => {
    if (onProgress) onProgress(10)
    
    // Ensure output directory exists
    if (!fs.existsSync(outputDir)) {
      fs.mkdirSync(outputDir, { recursive: true })
    }

    if (onProgress) onProgress(30)

    fs.createReadStream(archivePath)
      .pipe(unzipper.Extract({ path: outputDir }))
      .on('close', () => {
        if (onProgress) onProgress(100)
        resolve()
      })
      .on('error', (err: any) => {
        reject(err)
      })
  })
}
