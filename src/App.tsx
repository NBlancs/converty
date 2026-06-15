import { useState, useEffect, useRef, type ReactNode } from 'react'
import {
  Image, FileText, FileSpreadsheet, Film, Music, Package, File,
  FolderOpen, Sun, Moon, Download, X, FolderSearch, Trash2, Zap,
  Settings, Clock, PenLine
} from 'lucide-react'
import './App.css'

interface ConversionFile {
  id: string
  name: string
  path: string
  size: number
  type: string
  ext: string
  status: 'queued' | 'converting' | 'completed' | 'failed'
  progress: number
  error?: string
  outputPath?: string
}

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

function App() {
  const [files, setFiles] = useState<ConversionFile[]>([])
  const [targetFormat, setTargetFormat] = useState<string>('')
  const [outputFolder, setOutputFolder] = useState<string>('')
  const [history, setHistory] = useState<HistoryItem[]>([])
  const [activeTab, setActiveTab] = useState<'settings' | 'history'>('settings')
  const [dragActive, setDragActive] = useState<boolean>(false)
  const [theme, setTheme] = useState<'dark' | 'light'>('dark')
  
  // Options
  const [imageQuality, setImageQuality] = useState<number>(80)
  const [keepMetadata, setKeepMetadata] = useState<boolean>(false)
  const [pdfRange, setPdfRange] = useState<string>('')
  const [mediaBitrate, setMediaBitrate] = useState<string>('')
  const [mediaFps, setMediaFps] = useState<number>(30)

  const fileInputRef = useRef<HTMLInputElement>(null)

  // Load theme and output folder path on mount
  useEffect(() => {
    // Set theme
    document.documentElement.setAttribute('data-theme', theme)

    // Load initial data from Electron main process
    const initData = async () => {
      try {
        const defaultFolder = await window.converty.getOutputFolder()
        if (defaultFolder) {
          setOutputFolder(defaultFolder)
        }
        
        const pastHistory = await window.converty.getHistory()
        setHistory(pastHistory)
      } catch (err) {
        console.error('Failed to load initial Electron settings:', err)
      }
    }
    
    initData()
  }, [])

  // Listen for progress updates from main process
  useEffect(() => {
    if (!window.converty || !window.converty.onProgress) return

    const unsubscribe = window.converty.onProgress((_event, data) => {
      setFiles((prevFiles) =>
        prevFiles.map((file) => {
          if (file.id === data.jobId) {
            return {
              ...file,
              progress: data.progress,
              status: data.status as any,
              error: data.error,
              outputPath: data.outputPath
            }
          }
          return file
        })
      )

      // Refresh history if a job completes
      if (data.status === 'completed' || data.status === 'failed') {
        window.converty.getHistory().then((pastHistory) => {
          setHistory(pastHistory)
        })
      }
    })

    return () => {
      unsubscribe()
    }
  }, [])

  // Handle light/dark theme toggle
  const toggleTheme = () => {
    const nextTheme = theme === 'dark' ? 'light' : 'dark'
    setTheme(nextTheme)
    document.documentElement.setAttribute('data-theme', nextTheme)
  }

  // Select output directory
  const handleSelectOutputFolder = async () => {
    try {
      const folder = await window.converty.selectOutputFolder()
      if (folder) {
        setOutputFolder(folder)
      }
    } catch (err) {
      console.error(err)
    }
  }

  // Drag handlers
  const handleDrag = (e: React.DragEvent) => {
    e.preventDefault()
    e.stopPropagation()
    if (e.type === 'dragenter' || e.type === 'dragover') {
      setDragActive(true)
    } else if (e.type === 'dragleave') {
      setDragActive(false)
    }
  }

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault()
    e.stopPropagation()
    setDragActive(false)

    if (e.dataTransfer.files && e.dataTransfer.files[0]) {
      addFiles(Array.from(e.dataTransfer.files))
    }
  }

  // File selection
  const handleFileSelectBtn = () => {
    fileInputRef.current?.click()
  }

  const handleFileInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      addFiles(Array.from(e.target.files))
    }
  }

  const addFiles = (selectedFiles: File[]) => {
    const newFiles: ConversionFile[] = selectedFiles.map((f: any) => {
      // Electron File object usually has `path` property representing absolute path
      const filePath = f.path || f.name
      const ext = filePath.slice(filePath.lastIndexOf('.')).toLowerCase()
      
      return {
        id: Math.random().toString(36).substring(2, 9),
        name: f.name,
        path: filePath,
        size: f.size,
        type: f.type,
        ext: ext,
        status: 'queued',
        progress: 0
      }
    })

    setFiles((prev) => [...prev, ...newFiles])

    // Set default target format if empty
    if (newFiles.length > 0 && !targetFormat) {
      const available = getTargetFormats(newFiles[0].ext)
      if (available.length > 0) {
        setTargetFormat(available[0].toLowerCase())
      }
    }
  }

  // Remove file from queue
  const removeFile = (id: string) => {
    setFiles((prev) => prev.filter((f) => f.id !== id))
  }

  // Clear all files
  const clearQueue = () => {
    setFiles([])
  }

  // Cancel conversion
  const cancelConversion = async (id: string) => {
    try {
      await window.converty.cancelConversion(id)
      setFiles((prev) =>
        prev.map((f) => (f.id === id ? { ...f, status: 'failed', error: 'Canceled by user' } : f))
      )
    } catch (err) {
      console.error(err)
    }
  }

  // Trigger conversion
  const handleStartConversion = async () => {
    if (files.length === 0 || !targetFormat) return

    // Pre-calculate options
    const options: any = {}
    if (['png', 'jpg', 'jpeg', 'webp', 'avif', 'tiff'].includes(targetFormat)) {
      options.quality = imageQuality
      options.keepMetadata = keepMetadata
    } else if (targetFormat === 'pdf') {
      // Check if merge or split
      if (files.length > 1) {
        options.merge = true
        options.filesToMerge = files.map(f => f.path)
      } else if (pdfRange) {
        options.split = true
        options.range = pdfRange
      }
    } else if (['mp3', 'wav', 'ogg', 'flac', 'aac', 'm4a', 'mp4', 'mkv', 'webm', 'mov', 'avi'].includes(targetFormat)) {
      if (mediaBitrate) options.bitrate = mediaBitrate
      options.fps = mediaFps
    } else if (targetFormat === 'zip' || targetFormat === 'tar') {
      options.filesToCompress = files.map(f => f.path)
    }

    // Update all queued files to converting status
    setFiles((prev) =>
      prev.map((f) => (f.status === 'queued' || f.status === 'failed' ? { ...f, status: 'converting', progress: 0 } : f))
    )

    // For PDF Merge or ZIP compression, it operates on a group level
    if (targetFormat === 'zip' || targetFormat === 'tar' || (targetFormat === 'pdf' && files.length > 1)) {
      const gJobId = Math.random().toString(36).substring(2, 9)
      
      // We create a representative conversion item in state
      const groupFile: ConversionFile = {
        id: gJobId,
        name: targetFormat === 'pdf' ? 'Merged_Document.pdf' : `Archive.${targetFormat}`,
        path: files[0].path,
        size: files.reduce((acc, f) => acc + f.size, 0),
        type: 'archive',
        ext: `.${targetFormat}`,
        status: 'converting',
        progress: 0
      }
      
      setFiles([groupFile])

      try {
        await window.converty.startConversion(gJobId, files[0].path, targetFormat, options)
      } catch (err) {
        console.error(err)
      }
      return
    }

    // Otherwise, convert each file individually in parallel/queue
    for (const file of files) {
      if (file.status === 'completed') continue
      
      try {
        await window.converty.startConversion(file.id, file.path, targetFormat, options)
      } catch (err) {
        console.error(`Failed to trigger conversion for ${file.name}:`, err)
        setFiles((prev) =>
          prev.map((f) => (f.id === file.id ? { ...f, status: 'failed', error: String(err) } : f))
        )
      }
    }
  }

  // Open file path in system file manager
  const handleOpenPath = async (targetPath: string) => {
    try {
      await window.converty.openPath(targetPath)
    } catch (err) {
      console.error(err)
    }
  }

  // Clear history
  const handleClearHistory = async () => {
    try {
      const cleared = await window.converty.clearHistory()
      if (cleared) {
        setHistory([])
      }
    } catch (err) {
      console.error(err)
    }
  }

  // Format Helpers
  const getTargetFormats = (fileExtension: string): string[] => {
    const ext = fileExtension.toLowerCase()
    // Normalize extension aliases
    const normalizedExt = ext === '.jpeg' ? '.jpg' : ext

    let formats: string[] = []

    if (['.jpg', '.jpeg', '.png', '.webp', '.avif', '.tiff', '.gif', '.bmp', '.heic'].includes(ext)) {
      formats = ['PNG', 'JPG', 'WEBP', 'AVIF', 'TIFF', 'GIF']
    } else if (ext === '.pdf') {
      formats = ['TXT', 'DOCX']
    } else if (['.docx', '.odt', '.rtf', '.txt'].includes(ext)) {
      formats = ['PDF', 'HTML', 'MD', 'TXT']
    } else if (['.xlsx', '.csv', '.json'].includes(ext)) {
      formats = ['XLSX', 'CSV', 'JSON']
    } else if (['.mp4', '.mkv', '.webm', '.mov', '.avi'].includes(ext)) {
      formats = ['MP4', 'MKV', 'WebM', 'MOV', 'AVI', 'GIF', 'MP3', 'WAV', 'FLAC', 'AAC']
    } else if (['.mp3', '.wav', '.ogg', '.flac', '.aac', '.m4a'].includes(ext)) {
      formats = ['MP3', 'WAV', 'OGG', 'FLAC', 'AAC', 'M4A']
    } else if (['.json', '.yaml', '.yml', '.csv'].includes(ext)) {
      formats = ['JSON', 'YAML', 'CSV']
    } else {
      formats = ['ZIP', 'TAR']
    }

    // Filter out the source format to prevent same-format conversion
    return formats.filter((fmt) => {
      const fmtNormalized = fmt.toLowerCase() === 'jpg' ? '.jpg' : `.${fmt.toLowerCase()}`
      return fmtNormalized !== normalizedExt
    })
  }

  // Get file type icon
  const getFileIcon = (fileExtension: string): ReactNode => {
    const ext = fileExtension.toLowerCase()
    const size = 18
    if (['.jpg', '.jpeg', '.png', '.webp', '.avif', '.tiff', '.gif', '.bmp', '.heic'].includes(ext)) return <Image size={size} />
    if (ext === '.pdf') return <FileText size={size} />
    if (['.docx', '.odt', '.rtf'].includes(ext)) return <PenLine size={size} />
    if (['.xlsx', '.csv', '.json'].includes(ext)) return <FileSpreadsheet size={size} />
    if (['.mp4', '.mkv', '.webm', '.mov', '.avi'].includes(ext)) return <Film size={size} />
    if (['.mp3', '.wav', '.ogg', '.flac', '.aac', '.m4a'].includes(ext)) return <Music size={size} />
    if (['.zip', '.tar', '.gz'].includes(ext)) return <Package size={size} />
    return <File size={size} />
  }

  // Human readable file size
  const formatBytes = (bytes: number, decimals = 2) => {
    if (bytes === 0) return '0 Bytes'
    const k = 1024
    const dm = decimals < 0 ? 0 : decimals
    const sizes = ['Bytes', 'KB', 'MB', 'GB', 'TB']
    const i = Math.floor(Math.log(bytes) / Math.log(k))
    return parseFloat((bytes / Math.pow(k, i)).toFixed(dm)) + ' ' + sizes[i]
  }

  // Available target options based on first selected file
  const availableFormats = files.length > 0 ? getTargetFormats(files[0].ext) : []

  return (
    <>
      {/* Titlebar & Header */}
      <header className="app-header">
        <div className="title-section">
          <h1><img src="./Converty.png" alt="Converty" style={{ width: '28px', height: '28px', borderRadius: '6px' }} /> Converty</h1>
          <p>Offline Desktop File Converter</p>
        </div>
        <div className="header-actions">
          <button className="btn" onClick={handleSelectOutputFolder} title={outputFolder}>
            <FolderOpen size={14} style={{ marginRight: '4px' }} /> Output: {outputFolder ? outputFolder.slice(outputFolder.lastIndexOf('\\') + 1) || outputFolder : 'Select Path'}
          </button>
          <button className="theme-toggle" onClick={toggleTheme} title="Toggle Theme">
            {theme === 'dark' ? <Sun size={16} /> : <Moon size={16} />}
          </button>
        </div>
      </header>

      {/* Main Content Workspace */}
      <div className="app-container">
        
        {/* Left conversion panel */}
        <main className="main-workspace">
          
          {/* Dropzone */}
          {files.length === 0 ? (
            <div 
              className={`dropzone glass-panel ${dragActive ? 'drag-active' : ''}`}
              onDragEnter={handleDrag}
              onDragOver={handleDrag}
              onDragLeave={handleDrag}
              onDrop={handleDrop}
              onClick={handleFileSelectBtn}
            >
              <input 
                type="file" 
                ref={fileInputRef} 
                onChange={handleFileInputChange} 
                multiple 
                style={{ display: 'none' }}
              />
              <div className="dropzone-icon"><Download size={48} strokeWidth={1.5} /></div>
              <h3>Drag and drop files here</h3>
              <p>Supports Images, PDF, Video, Audio, Word, Excel, CSV, JSON, ZIP</p>
              <button className="btn btn-primary" style={{ marginTop: '0.5rem' }}>Select Files</button>
            </div>
          ) : (
            /* Queue List */
            <div className="glass-panel queue-container">
              <div className="queue-title">
                <span>Selected Queue ({files.length} {files.length === 1 ? 'file' : 'files'})</span>
                <div style={{ display: 'flex', gap: '0.5rem' }}>
                  <button className="btn" style={{ padding: '2px 8px', fontSize: '0.75rem' }} onClick={handleFileSelectBtn}>+ Add</button>
                  <button className="btn" style={{ padding: '2px 8px', fontSize: '0.75rem' }} onClick={clearQueue}>Clear</button>
                </div>
              </div>
              
              <input 
                type="file" 
                ref={fileInputRef} 
                onChange={handleFileInputChange} 
                multiple 
                style={{ display: 'none' }}
              />

              {files.map((file) => (
                <div key={file.id} className="file-card">
                  <div className="file-icon">{getFileIcon(file.ext)}</div>
                  <div className="file-details">
                    <div className="file-name" title={file.name}>{file.name}</div>
                    <div className="file-meta">
                      <span>{formatBytes(file.size)}</span>
                      <span>•</span>
                      <span className={`file-status-badge status-${file.status}`}>{file.status}</span>
                      {file.error && <span style={{ color: 'var(--color-error)' }}>({file.error})</span>}
                    </div>
                  </div>

                  <div className="file-actions">
                    {file.status === 'converting' && (
                      <button className="btn btn-icon" onClick={() => cancelConversion(file.id)} title="Cancel"><X size={14} /></button>
                    )}
                    {file.status === 'completed' && file.outputPath && (
                      <button className="btn btn-icon" onClick={() => handleOpenPath(file.outputPath!)} title="Show in File Explorer"><FolderSearch size={14} /></button>
                    )}
                    {file.status !== 'converting' && (
                      <button className="btn btn-icon" onClick={() => removeFile(file.id)} title="Remove"><Trash2 size={14} /></button>
                    )}
                  </div>

                  {/* Progress Slider */}
                  {file.status === 'converting' && (
                    <div className="progress-container">
                      <div className="progress-bar" style={{ width: `${file.progress}%` }}></div>
                    </div>
                  )}
                </div>
              ))}

              {/* Action converting trigger */}
              <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: '1rem' }}>
                <button 
                  className="btn btn-primary" 
                  onClick={handleStartConversion} 
                  disabled={files.some(f => f.status === 'converting') || !targetFormat}
                >
                  <Zap size={14} style={{ marginRight: '4px' }} /> Start Conversion
                </button>
              </div>
            </div>
          )}
        </main>

        {/* Right sidebar */}
        <aside className="sidebar">
          <div className="sidebar-tabs">
            <button 
              className={`sidebar-tab ${activeTab === 'settings' ? 'active' : ''}`}
              onClick={() => setActiveTab('settings')}
            >
              <Settings size={14} style={{ marginRight: '4px' }} /> Settings
            </button>
            <button 
              className={`sidebar-tab ${activeTab === 'history' ? 'active' : ''}`}
              onClick={() => setActiveTab('history')}
            >
              <Clock size={14} style={{ marginRight: '4px' }} /> History
            </button>
          </div>

          <div className="sidebar-content">
            {activeTab === 'settings' ? (
              <div className="settings-section">
                
                {/* Target Format Picker */}
                <div className="settings-group">
                  <label>Convert To</label>
                  {files.length > 0 ? (
                    <div className="format-picker-grid">
                      {availableFormats.map((fmt) => (
                        <button
                          key={fmt}
                          className={`format-picker-btn ${targetFormat === fmt.toLowerCase().split(' ')[0] ? 'active' : ''}`}
                          onClick={() => setTargetFormat(fmt.toLowerCase().split(' ')[0])}
                        >
                          {fmt}
                        </button>
                      ))}
                    </div>
                  ) : (
                    <div style={{ color: 'var(--text-tertiary)', fontSize: '0.82rem', fontStyle: 'italic' }}>
                      Add a file to see available target formats.
                    </div>
                  )}
                </div>

                {/* PDF Specific Settings */}
                {targetFormat === 'pdf' && files.length === 1 && (
                  <div className="settings-group glass-panel" style={{ padding: '10px 14px' }}>
                    <label>PDF Page Range (Optional)</label>
                    <input 
                      type="text" 
                      className="input-control"
                      placeholder="e.g. 1-3, 5, 7-10" 
                      value={pdfRange}
                      onChange={(e) => setPdfRange(e.target.value)}
                    />
                    <span style={{ fontSize: '0.75rem', color: 'var(--text-tertiary)', marginTop: '2px' }}>
                      Leave blank to extract all pages.
                    </span>
                  </div>
                )}

                {/* PDF Merge Info */}
                {targetFormat === 'pdf' && files.length > 1 && (
                  <div className="option-row" style={{ fontSize: '0.8rem', color: 'var(--text-secondary)' }}>
                    <span>Multiple PDFs selected. They will be merged into a single document.</span>
                  </div>
                )}

                {/* Image Specific Settings */}
                {['png', 'jpg', 'jpeg', 'webp', 'avif', 'tiff'].includes(targetFormat) && (
                  <div className="settings-section glass-panel" style={{ padding: '12px' }}>
                    <div className="settings-group">
                      <label>Image Quality ({imageQuality}%)</label>
                      <div className="slider-container">
                        <input 
                          type="range" 
                          min="10" 
                          max="100" 
                          value={imageQuality} 
                          onChange={(e) => setImageQuality(Number(e.target.value))}
                        />
                        <span className="slider-val">{imageQuality}</span>
                      </div>
                    </div>

                    <div className="option-row">
                      <label htmlFor="keep-meta">Keep EXIF Metadata</label>
                      <label className="toggle-switch">
                        <input 
                          type="checkbox" 
                          id="keep-meta"
                          checked={keepMetadata} 
                          onChange={(e) => setKeepMetadata(e.target.checked)}
                        />
                        <span className="slider-round"></span>
                      </label>
                    </div>
                  </div>
                )}

                {/* Media Specific Settings */}
                {['mp3', 'wav', 'ogg', 'flac', 'aac', 'mp4', 'mkv', 'webm', 'mov', 'avi'].includes(targetFormat) && (
                  <div className="settings-section glass-panel" style={{ padding: '12px' }}>
                    <div className="settings-group">
                      <label>Audio/Video Bitrate (Optional)</label>
                      <select 
                        className="select-control"
                        value={mediaBitrate}
                        onChange={(e) => setMediaBitrate(e.target.value)}
                      >
                        <option value="">Default Bitrate</option>
                        <option value="128k">128 kbps (Standard Audio)</option>
                        <option value="192k">192 kbps (High Quality Audio)</option>
                        <option value="320k">320 kbps (Premium Audio)</option>
                        <option value="1000k">1000 kbps (Compressed Video)</option>
                        <option value="2500k">2500 kbps (High Quality Video)</option>
                      </select>
                    </div>

                    {!['mp3', 'wav', 'ogg', 'flac', 'aac'].includes(targetFormat) && (
                      <div className="settings-group">
                        <label>Target FPS ({mediaFps})</label>
                        <div className="slider-container">
                          <input 
                            type="range" 
                            min="10" 
                            max="60" 
                            step="5"
                            value={mediaFps} 
                            onChange={(e) => setMediaFps(Number(e.target.value))}
                          />
                          <span className="slider-val">{mediaFps}</span>
                        </div>
                      </div>
                    )}
                  </div>
                )}
                
              </div>
            ) : (
              /* History Content */
              <div className="history-section">
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem' }}>
                  <span style={{ fontSize: '0.8rem', color: 'var(--text-tertiary)' }}>{history.length} items logged</span>
                  {history.length > 0 && (
                    <button className="btn" style={{ padding: '2px 8px', fontSize: '0.75rem' }} onClick={handleClearHistory}>
                      Clear All
                    </button>
                  )}
                </div>

                {history.length === 0 ? (
                  <div className="empty-placeholder">
                    <div className="empty-placeholder-icon"><Clock size={32} strokeWidth={1.5} /></div>
                    <div>No conversion history yet.</div>
                  </div>
                ) : (
                  <div className="history-list">
                    {history.map((item) => (
                      <div key={item.id} className="history-card">
                        <div className="history-header">
                          <div className="history-file-name" title={item.fileName}>{item.fileName}</div>
                          <span className="history-format-badge">{item.targetFormat}</span>
                        </div>
                        
                        <div className="history-details">
                          <span className="history-time">
                            {new Date(item.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                          </span>
                          <div className="history-actions">
                            <span className={`history-status-indicator ${item.status === 'completed' ? 'success' : 'failed'}`} title={item.status}></span>
                            {item.status === 'completed' && (
                              <button 
                                className="btn" 
                                style={{ padding: '2px 6px', fontSize: '0.7rem' }}
                                onClick={() => handleOpenPath(item.outputPath)}
                              >
                                Reveal
                              </button>
                            )}
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        </aside>
      </div>
    </>
  )
}

export default App
