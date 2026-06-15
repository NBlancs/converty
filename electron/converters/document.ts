import fs from 'node:fs'
import path from 'node:path'
import { execFile } from 'node:child_process'
import mammoth from 'mammoth'
import * as XLSX from 'xlsx'

/**
 * Checks if LibreOffice (soffice) is available in the system path.
 */
export function isLibreOfficeAvailable(): Promise<boolean> {
  return new Promise((resolve) => {
    // Try to run soffice directly
    execFile('soffice', ['--version'], (err) => {
      if (!err) {
        resolve(true)
      } else {
        // Try common Windows installation paths
        const paths = [
          'C:\\Program Files\\LibreOffice\\program\\soffice.exe',
          'C:\\Program Files (x86)\\LibreOffice\\program\\soffice.exe'
        ]
        const found = paths.some(p => fs.existsSync(p))
        resolve(found)
      }
    })
  })
}

/**
 * Run LibreOffice CLI to convert document.
 */
function runLibreOfficeConvert(filePath: string, outputDir: string, targetFormat: string): Promise<string> {
  return new Promise((resolve, reject) => {
    // Check if we need to use full path on Windows
    let sofficeCmd = 'soffice'
    const paths = [
      'C:\\Program Files\\LibreOffice\\program\\soffice.exe',
      'C:\\Program Files (x86)\\LibreOffice\\program\\soffice.exe'
    ]
    for (const p of paths) {
      if (fs.existsSync(p)) {
        sofficeCmd = p
        break
      }
    }

    const baseName = path.basename(filePath, path.extname(filePath))
    const args = [
      '--headless',
      '--convert-to',
      targetFormat,
      '--outdir',
      outputDir,
      filePath
    ]

    execFile(sofficeCmd, args, (err) => {
      if (err) {
        return reject(err)
      }
      
      const expectedOutput = path.join(outputDir, `${baseName}.${targetFormat}`)
      resolve(expectedOutput)
    })
  })
}

/**
 * Converts documents (DOCX, ODT, RTF, TXT, HTML, PDF).
 */
export async function convertDocument(
  filePath: string,
  outputPath: string,
  targetFormat: string,
  onProgress?: (p: number) => void
): Promise<void> {
  const ext = path.extname(filePath).toLowerCase()
  const target = targetFormat.toLowerCase()
  const outputDir = path.dirname(outputPath)

  if (onProgress) onProgress(10)

  // 1. Spreadsheet / SheetJS conversions
  if (['xlsx', 'csv', 'json'].includes(target) && ['.xlsx', '.csv', '.json'].includes(ext)) {
    if (onProgress) onProgress(30)
    
    let workbook: XLSX.WorkBook
    
    if (ext === '.json') {
      const jsonContent = await fs.promises.readFile(filePath, 'utf8')
      const jsonData = JSON.parse(jsonContent)
      
      workbook = XLSX.utils.book_new()
      const ws = Array.isArray(jsonData) 
        ? XLSX.utils.json_to_sheet(jsonData)
        : XLSX.utils.json_to_sheet([jsonData])
      XLSX.utils.book_append_sheet(workbook, ws, 'Sheet1')
    } else {
      workbook = XLSX.readFile(filePath)
    }

    if (onProgress) onProgress(60)

    if (target === 'csv') {
      const firstSheet = workbook.SheetNames[0]
      const sheet = workbook.Sheets[firstSheet]
      const csv = XLSX.utils.sheet_to_csv(sheet)
      await fs.promises.writeFile(outputPath, csv, 'utf8')
    } else if (target === 'json') {
      const firstSheet = workbook.SheetNames[0]
      const sheet = workbook.Sheets[firstSheet]
      const json = XLSX.utils.sheet_to_json(sheet)
      await fs.promises.writeFile(outputPath, JSON.stringify(json, null, 2), 'utf8')
    } else if (target === 'xlsx') {
      XLSX.writeFile(workbook, outputPath)
    }
    
    if (onProgress) onProgress(100)
    return
  }

  // 2. Mammoth DOCX -> Markdown/HTML/Text conversions
  if (ext === '.docx' && ['html', 'md', 'txt'].includes(target)) {
    if (onProgress) onProgress(40)
    
    if (target === 'html') {
      const result = await mammoth.convertToHtml({ path: filePath })
      await fs.promises.writeFile(outputPath, result.value, 'utf8')
    } else if (target === 'md') {
      const result = await (mammoth as any).convertToMarkdown({ path: filePath })
      await fs.promises.writeFile(outputPath, result.value, 'utf8')
    } else if (target === 'txt') {
      const result = await mammoth.extractRawText({ path: filePath })
      await fs.promises.writeFile(outputPath, result.value, 'utf8')
    }
    
    if (onProgress) onProgress(100)
    return
  }

  // 3. Fallback/LibreOffice for DOCX -> PDF, ODT -> PDF, RTF -> PDF, etc.
  const isLibreOfficeSupportedFormat = ['.docx', '.odt', '.rtf', '.xlsx', '.pptx', '.txt'].includes(ext)
  
  if (isLibreOfficeSupportedFormat && target === 'pdf') {
    const available = await isLibreOfficeAvailable()
    if (!available) {
      throw new Error('LibreOffice (soffice) is required on the system path to convert documents to PDF.')
    }
    
    if (onProgress) onProgress(50)
    const resultFile = await runLibreOfficeConvert(filePath, outputDir, 'pdf')
    
    // Rename/move if needed (soffice outputs in the outputDir with original name + .pdf)
    if (resultFile !== outputPath && fs.existsSync(resultFile)) {
      await fs.promises.rename(resultFile, outputPath)
    }
    
    if (onProgress) onProgress(100)
    return
  }

  throw new Error(`Unsupported document conversion: ${ext} to ${target}`)
}
