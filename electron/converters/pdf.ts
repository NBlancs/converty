import fs from 'node:fs'
import path from 'node:path'
import { pathToFileURL } from 'node:url'
import { PDFDocument } from 'pdf-lib'

/**
 * Merge multiple PDF files into one.
 */
export async function mergePDFs(filePaths: string[], outputPath: string, onProgress?: (p: number) => void): Promise<void> {
  const mergedPdf = await PDFDocument.create()
  
  for (let i = 0; i < filePaths.length; i++) {
    const filePath = filePaths[i]
    const pdfBytes = await fs.promises.readFile(filePath)
    const pdf = await PDFDocument.load(pdfBytes)
    const copiedPages = await mergedPdf.copyPages(pdf, pdf.getPageIndices())
    copiedPages.forEach((page) => mergedPdf.addPage(page))
    
    if (onProgress) {
      onProgress(Math.round(((i + 1) / filePaths.length) * 100))
    }
  }
  
  const mergedPdfBytes = await mergedPdf.save()
  await fs.promises.writeFile(outputPath, mergedPdfBytes)
}

/**
 * Split a PDF file. Can split all pages into separate files, or extract a specific range.
 */
export async function splitPDF(
  filePath: string,
  outputDir: string,
  options: { range?: string } = {},
  onProgress?: (p: number) => void
): Promise<string[]> {
  const pdfBytes = await fs.promises.readFile(filePath)
  const srcPdf = await PDFDocument.load(pdfBytes)
  const pageCount = srcPdf.getPageCount()
  const createdFiles: string[] = []
  
  const baseName = path.basename(filePath, path.extname(filePath))
  
  let pagesToExtract: number[] = []
  
  if (options.range) {
    // Parse range e.g., "1-3, 5, 7-10"
    const parts = options.range.split(',')
    for (const part of parts) {
      const trimmed = part.trim()
      if (trimmed.includes('-')) {
        const [startStr, endStr] = trimmed.split('-')
        const start = parseInt(startStr, 10) - 1
        const end = parseInt(endStr, 10) - 1
        for (let i = start; i <= end; i++) {
          if (i >= 0 && i < pageCount) {
            pagesToExtract.push(i)
          }
        }
      } else {
        const val = parseInt(trimmed, 10) - 1
        if (val >= 0 && val < pageCount) {
          pagesToExtract.push(val)
        }
      }
    }
  } else {
    // Default to extracting all pages individually
    for (let i = 0; i < pageCount; i++) {
      pagesToExtract.push(i)
    }
  }
  
  // Remove duplicates and sort
  pagesToExtract = Array.from(new Set(pagesToExtract)).sort((a, b) => a - b)
  
  if (options.range) {
    // Save range as a single file
    const newPdf = await PDFDocument.create()
    const copiedPages = await newPdf.copyPages(srcPdf, pagesToExtract)
    copiedPages.forEach((page) => newPdf.addPage(page))
    
    const outPath = path.join(outputDir, `${baseName}_extracted.pdf`)
    const newPdfBytes = await newPdf.save()
    await fs.promises.writeFile(outPath, newPdfBytes)
    createdFiles.push(outPath)
    
    if (onProgress) onProgress(100)
  } else {
    // Save each page individually
    for (let idx = 0; idx < pagesToExtract.length; idx++) {
      const pageIndex = pagesToExtract[idx]
      const newPdf = await PDFDocument.create()
      const [copiedPage] = await newPdf.copyPages(srcPdf, [pageIndex])
      newPdf.addPage(copiedPage)
      
      const outPath = path.join(outputDir, `${baseName}_page_${pageIndex + 1}.pdf`)
      const newPdfBytes = await newPdf.save()
      await fs.promises.writeFile(outPath, newPdfBytes)
      createdFiles.push(outPath)
      
      if (onProgress) {
        onProgress(Math.round(((idx + 1) / pagesToExtract.length) * 100))
      }
    }
  }
  
  return createdFiles;
}

/**
 * Basic PDF text extractor using pdfjs-dist.
 */
export async function pdfToText(filePath: string, outputPath: string, onProgress?: (p: number) => void): Promise<void> {
  // We use pdfjs-dist node import
  // pdfjs-dist packages need standard loading
  const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs')
  pdfjs.GlobalWorkerOptions.workerSrc = pathToFileURL(
    path.join(process.env.APP_ROOT || '', 'node_modules/pdfjs-dist/legacy/build/pdf.worker.mjs')
  ).toString()
  
  const data = new Uint8Array(await fs.promises.readFile(filePath))
  const loadingTask = pdfjs.getDocument({ data })
  const pdf = await loadingTask.promise
  const numPages = pdf.numPages
  
  let fullText = ''
  
  for (let i = 1; i <= numPages; i++) {
    const page = await pdf.getPage(i)
    const textContent = await page.getTextContent()
    const pageText = textContent.items
      .map((item: any) => item.str)
      .join(' ')
    
    fullText += `--- Page ${i} ---\n${pageText}\n\n`
    
    if (onProgress) {
      onProgress(Math.round((i / numPages) * 100))
    }
  }
  
  await fs.promises.writeFile(outputPath, fullText, 'utf8')
}

/**
 * Convert PDF to DOCX document.
 */
export async function pdfToDocx(filePath: string, outputPath: string, onProgress?: (p: number) => void): Promise<void> {
  const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs')
  pdfjs.GlobalWorkerOptions.workerSrc = pathToFileURL(
    path.join(process.env.APP_ROOT || '', 'node_modules/pdfjs-dist/legacy/build/pdf.worker.mjs')
  ).toString()
  const docxModule = await import('docx')
  const { Document, Packer, Paragraph, TextRun } = docxModule
  
  if (onProgress) onProgress(5)
  
  const data = new Uint8Array(await fs.promises.readFile(filePath))
  const loadingTask = pdfjs.getDocument({ data })
  const pdf = await loadingTask.promise
  const numPages = pdf.numPages
  
  if (onProgress) onProgress(10)
  
  const allParagraphs: InstanceType<typeof Paragraph>[] = []
  
  for (let i = 1; i <= numPages; i++) {
    const page = await pdf.getPage(i)
    const textContent = await page.getTextContent()
    
    // Group text items by y coordinate to preserve basic layout
    const pageLines: { [key: number]: string[] } = {}
    for (const item of textContent.items as any[]) {
      if (item.str) {
        const y = Math.round(item.transform[5])
        if (!pageLines[y]) {
          pageLines[y] = []
        }
        pageLines[y].push(item.str)
      }
    }
    
    const sortedY = Object.keys(pageLines)
      .map(Number)
      .sort((a, b) => b - a)
      
    // Add page header
    allParagraphs.push(new Paragraph({
      children: [
        new TextRun({
          text: `--- Page ${i} ---`,
          bold: true,
          color: '666666',
          size: 20
        })
      ],
      spacing: { before: 240, after: 120 }
    }))

    for (const y of sortedY) {
      const lineText = pageLines[y].join(' ').trim()
      if (lineText) {
        allParagraphs.push(new Paragraph({
          children: [
            new TextRun({
              text: lineText,
              size: 24
            })
          ],
          spacing: {
            after: 100
          }
        }))
      }
    }
    
    if (onProgress) {
      onProgress(10 + Math.round((i / numPages) * 80))
    }
  }
  
  const doc = new Document({
    sections: [{
      properties: {},
      children: allParagraphs
    }]
  })
  
  if (onProgress) onProgress(92)
  
  // Generate the DOCX file as a Buffer
  const buffer = await Packer.toBuffer(doc)
  
  if (onProgress) onProgress(96)
  
  // Write the buffer — ensure it's a proper Node Buffer
  const nodeBuffer = Buffer.isBuffer(buffer) ? buffer : Buffer.from(buffer)
  await fs.promises.writeFile(outputPath, nodeBuffer)
  
  // Verify the file was written and has content
  const stats = await fs.promises.stat(outputPath)
  if (stats.size < 100) {
    throw new Error('Generated DOCX file appears to be empty or corrupt')
  }
  
  if (onProgress) onProgress(100)
}

