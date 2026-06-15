import { app, BrowserWindow, ipcMain, dialog, shell, Menu } from 'electron'
import { fileURLToPath } from 'node:url'
import path from 'node:path'
import fs from 'node:fs'
import PQueue from 'p-queue'

// Import converters
import { mergePDFs, splitPDF, pdfToText, pdfToDocx } from './converters/pdf'
import { convertImage } from './converters/image'
import { convertDocument } from './converters/document'
import { convertMedia, cancelMediaConvert } from './converters/media'
import { compressArchive, extractArchive } from './converters/archive'
import { convertData } from './converters/data'

const __dirname = path.dirname(fileURLToPath(import.meta.url))

process.env.APP_ROOT = path.join(__dirname, '..')

export const VITE_DEV_SERVER_URL = process.env['VITE_DEV_SERVER_URL']
export const MAIN_DIST = path.join(process.env.APP_ROOT, 'dist-electron')
export const RENDERER_DIST = path.join(process.env.APP_ROOT, 'dist')

process.env.VITE_PUBLIC = VITE_DEV_SERVER_URL ? path.join(process.env.APP_ROOT, 'public') : RENDERER_DIST

let win: BrowserWindow | null

// Initialize Queue
const queue = new PQueue({ concurrency: 2 })

// Simple file-based storage for settings & history
const settingsPath = path.join(app.getPath('userData'), 'converty_settings.json')
interface HistoryItem {
  id: string
  fileName: string
  sourcePath: string
  outputPath: string
  targetFormat: string
  status: 'completed' | 'failed'
  timestamp: string
  error?: string
}
interface Settings {
  outputFolder: string
  history: HistoryItem[]
}

let settings: Settings = {
  outputFolder: '',
  history: []
}

function loadSettings() {
  try {
    if (!settings.outputFolder) {
      settings.outputFolder = app.getPath('downloads')
    }
    if (fs.existsSync(settingsPath)) {
      const data = fs.readFileSync(settingsPath, 'utf-8')
      const parsed = JSON.parse(data)
      settings = { ...settings, ...parsed }
    }
  } catch (err) {
    console.error('Failed to load settings:', err)
  }
}

function saveSettings() {
  try {
    fs.writeFileSync(settingsPath, JSON.stringify(settings, null, 2), 'utf-8')
  } catch (err) {
    console.error('Failed to save settings:', err)
  }
}

function createWindow() {
  loadSettings()
  
  // Remove default application menu (File, Edit, View, Window, Help)
  Menu.setApplicationMenu(null)
  
  win = new BrowserWindow({
    width: 1000,
    height: 700,
    minWidth: 800,
    minHeight: 600,
    icon: path.join(process.env.VITE_PUBLIC, 'Converty.png'),
    webPreferences: {
      preload: path.join(__dirname, 'preload.mjs'),
      nodeIntegration: false,
      contextIsolation: true
    }
  })

  // Test active push message to Renderer-process.
  win.webContents.on('did-finish-load', () => {
    win?.webContents.send('main-process-message', (new Date).toLocaleString())
  })

  if (VITE_DEV_SERVER_URL) {
    win.loadURL(VITE_DEV_SERVER_URL)
  } else {
    win.loadFile(path.join(RENDERER_DIST, 'index.html'))
  }
}

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit()
    win = null
  }
})

app.on('activate', () => {
  if (BrowserWindow.getAllWindows().length === 0) {
    createWindow()
  }
})

app.whenReady().then(createWindow)

// IPC API HANDLERS

// Select Output Folder
ipcMain.handle('select-output-folder', async () => {
  if (!win) return null
  const result = await dialog.showOpenDialog(win, {
    properties: ['openDirectory']
  })
  if (result.canceled) {
    return settings.outputFolder
  }
  settings.outputFolder = result.filePaths[0]
  saveSettings()
  return settings.outputFolder
})

// Get Output Folder (just returns path, does not open dialog)
ipcMain.handle('get-output-folder', () => {
  loadSettings()
  return settings.outputFolder
})

// Get History
ipcMain.handle('get-history', () => {
  return settings.history
})

// Clear History
ipcMain.handle('clear-history', () => {
  settings.history = []
  saveSettings()
  return true
})

// Open Path (reveal in explorer or open folder/file)
ipcMain.handle('open-path', async (_, targetPath: string) => {
  try {
    if (fs.existsSync(targetPath)) {
      shell.showItemInFolder(targetPath)
      return true
    }
    const dir = path.dirname(targetPath)
    if (fs.existsSync(dir)) {
      await shell.openPath(dir)
      return true
    }
    return false
  } catch (err) {
    console.error('Failed to open path:', err)
    return false
  }
})

// Cancel Conversion - handled inside the media converter for now, or just resolved
ipcMain.handle('cancel-conversion', async (_, jobId: string) => {
  return cancelMediaConvert(jobId)
})

// Start Conversion
ipcMain.handle('start-conversion', async (_, { jobId, filePath, targetFormat, options }) => {
  loadSettings()
  
  const ext = path.extname(filePath).toLowerCase()
  const target = targetFormat.toLowerCase()
  const baseName = path.basename(filePath, ext)
  
  // Construct output path
  let finalOutputPath = ''
  if (target === 'extract') {
    finalOutputPath = options?.extractDir || path.join(settings.outputFolder, `${baseName}_extracted`)
  } else {
    finalOutputPath = path.join(settings.outputFolder, `${baseName}_converted.${target}`)
  }

  // Ensure output directory exists
  const outputDir = path.dirname(finalOutputPath)
  if (!fs.existsSync(outputDir)) {
    fs.mkdirSync(outputDir, { recursive: true })
  }

  const task = async () => {
    try {
      console.log(`Starting job ${jobId} for ${filePath} -> ${targetFormat}`)
      
      const onProgress = (progress: number) => {
        if (win && !win.isDestroyed()) {
          win.webContents.send('conversion-progress', { jobId, progress, status: 'converting' })
        }
      }

      await performConversion(jobId, filePath, target, options || {}, finalOutputPath, onProgress)

      // Add to history
      const historyItem: HistoryItem = {
        id: jobId,
        fileName: path.basename(filePath),
        sourcePath: filePath,
        outputPath: finalOutputPath,
        targetFormat,
        status: 'completed',
        timestamp: new Date().toISOString()
      }
      settings.history.unshift(historyItem)
      saveSettings()

      if (win && !win.isDestroyed()) {
        win.webContents.send('conversion-progress', { jobId, progress: 100, status: 'completed', outputPath: finalOutputPath })
      }
      return { success: true, outputPath: finalOutputPath }
    } catch (err: any) {
      console.error(`Error in job ${jobId}:`, err)
      
      const historyItem: HistoryItem = {
        id: jobId,
        fileName: path.basename(filePath),
        sourcePath: filePath,
        outputPath: finalOutputPath,
        targetFormat,
        status: 'failed',
        timestamp: new Date().toISOString(),
        error: err.message || String(err)
      }
      settings.history.unshift(historyItem)
      saveSettings()

      if (win && !win.isDestroyed()) {
        win.webContents.send('conversion-progress', { jobId, progress: 0, status: 'failed', error: err.message || String(err) })
      }
      return { success: false, error: err.message || String(err) }
    }
  }

  // Queue the conversion task
  queue.add(task)
  return { success: true, queued: true }
})

async function performConversion(
  jobId: string,
  filePath: string,
  targetFormat: string,
  options: any,
  outputPath: string,
  onProgress: (p: number) => void
) {
  const ext = path.extname(filePath).toLowerCase()
  const target = targetFormat.toLowerCase()

  // Guard: reject same-format conversion
  const normalizedExt = ext === '.jpeg' ? '.jpg' : ext
  const normalizedTarget = target === 'jpeg' ? '.jpg' : `.${target}`
  if (normalizedExt === normalizedTarget) {
    throw new Error(`Cannot convert ${ext} to the same format (${target})`)
  }

  // 1. PDF conversions
  if (ext === '.pdf') {
    if (target === 'txt') {
      return pdfToText(filePath, outputPath, onProgress)
    }
    if (target === 'docx') {
      return pdfToDocx(filePath, outputPath, onProgress)
    }
    if (target === 'pdf') {
      if (options.merge) {
        const filesToMerge = options.filesToMerge || [filePath]
        return mergePDFs(filesToMerge, outputPath, onProgress)
      }
      // Default to split (range-based or individual pages)
      const outDir = path.dirname(outputPath)
      return splitPDF(filePath, outDir, { range: options.range }, onProgress)
    }
  }

  // 2. Image conversions
  const imageExtensions = ['.png', '.jpg', '.jpeg', '.webp', '.avif', '.tiff', '.gif', '.bmp', '.heic']
  if (imageExtensions.includes(ext) && imageExtensions.includes(`.${target}`)) {
    return convertImage(filePath, outputPath, target, options, onProgress)
  }

  // 3. Document / Spreadsheet conversions
  const docExtensions = ['.docx', '.odt', '.rtf', '.xlsx', '.csv', '.json', '.pptx', '.txt']
  if (docExtensions.includes(ext)) {
    if (['xlsx', 'csv', 'json', 'html', 'md', 'txt', 'pdf'].includes(target)) {
      return convertDocument(filePath, outputPath, target, onProgress)
    }
  }

  // 4. Video & Audio conversions
  const mediaExtensions = ['.mp4', '.mkv', '.webm', '.mov', '.avi', '.mp3', '.wav', '.ogg', '.flac', '.aac', '.m4a', '.gif']
  if (mediaExtensions.includes(ext) && mediaExtensions.includes(`.${target}`)) {
    return convertMedia(jobId, filePath, outputPath, target, options, onProgress)
  }

  // 5. Archive conversions
  if (target === 'zip' || target === 'tar') {
    const filesToCompress = options.filesToCompress || [filePath]
    return compressArchive(filesToCompress, outputPath, target, onProgress)
  }
  if (ext === '.zip' && target === 'extract') {
    const outDir = options.extractDir || path.join(path.dirname(outputPath), `${path.basename(filePath, '.zip')}_extracted`)
    return extractArchive(filePath, outDir, onProgress)
  }

  // 6. Data conversions
  const dataExtensions = ['.json', '.yaml', '.yml', '.csv']
  if (dataExtensions.includes(ext) && ['json', 'yaml', 'yml', 'csv'].includes(target)) {
    return convertData(filePath, outputPath, target, onProgress)
  }

  throw new Error(`Unsupported conversion from ${ext} to ${targetFormat}`)
}
