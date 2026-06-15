import sharp from 'sharp'

interface ImageConvertOptions {
  width?: number
  height?: number
  quality?: number
  keepMetadata?: boolean
}

/**
 * Convert, resize, and compress images using sharp.
 */
export async function convertImage(
  filePath: string,
  outputPath: string,
  targetFormat: string,
  options: ImageConvertOptions = {},
  onProgress?: (p: number) => void
): Promise<void> {
  let pipeline = sharp(filePath)
  
  if (onProgress) onProgress(20)
  
  // Resize if specified
  if (options.width || options.height) {
    pipeline = pipeline.resize({
      width: options.width || undefined,
      height: options.height || undefined,
      fit: 'inside',
      withoutEnlargement: true
    })
  }
  
  if (onProgress) onProgress(40)
  
  // Strip or keep metadata
  if (options.keepMetadata) {
    pipeline = pipeline.keepMetadata()
  } // By default, sharp strips metadata if keepMetadata is not called
  
  const format = targetFormat.toLowerCase()
  const quality = options.quality !== undefined ? options.quality : 80
  
  if (onProgress) onProgress(60)
  
  // Set format specific options
  switch (format) {
    case 'jpg':
    case 'jpeg':
      pipeline = pipeline.jpeg({ quality, mozjpeg: true })
      break
    case 'png':
      // sharp quality for png is maps 0-100 to compression level 0-9
      const compressionLevel = Math.min(9, Math.max(0, Math.floor((100 - quality) / 10)))
      pipeline = pipeline.png({ compressionLevel, palette: true })
      break
    case 'webp':
      pipeline = pipeline.webp({ quality })
      break
    case 'avif':
      pipeline = pipeline.avif({ quality, effort: 3 })
      break
    case 'tiff':
      pipeline = pipeline.tiff({ quality })
      break
    case 'gif':
      pipeline = pipeline.gif()
      break
    default:
      // Fallback
      break
  }
  
  if (onProgress) onProgress(80)
  
  await pipeline.toFile(outputPath)
  
  if (onProgress) onProgress(100)
}
