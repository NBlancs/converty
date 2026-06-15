import { ipcRenderer, contextBridge } from 'electron'

// --------- Expose some API to the Renderer process ---------
contextBridge.exposeInMainWorld('ipcRenderer', {
  on(...args: Parameters<typeof ipcRenderer.on>) {
    const [channel, listener] = args
    return ipcRenderer.on(channel, (event, ...args) => listener(event, ...args))
  },
  off(...args: Parameters<typeof ipcRenderer.off>) {
    const [channel, ...omit] = args
    return ipcRenderer.off(channel, ...omit)
  },
  send(...args: Parameters<typeof ipcRenderer.send>) {
    const [channel, ...omit] = args
    return ipcRenderer.send(channel, ...omit)
  },
  invoke(...args: Parameters<typeof ipcRenderer.invoke>) {
    const [channel, ...omit] = args
    return ipcRenderer.invoke(channel, ...omit)
  },

  // You can expose other APTs you need here.
  // ...
})

contextBridge.exposeInMainWorld('converty', {
  selectOutputFolder(): Promise<string | null> {
    return ipcRenderer.invoke('select-output-folder')
  },
  getOutputFolder(): Promise<string> {
    return ipcRenderer.invoke('get-output-folder')
  },
  startConversion(jobId: string, filePath: string, targetFormat: string, options: any): Promise<{ success: boolean; outputPath?: string; error?: string }> {
    return ipcRenderer.invoke('start-conversion', { jobId, filePath, targetFormat, options })
  },
  cancelConversion(jobId: string): Promise<boolean> {
    return ipcRenderer.invoke('cancel-conversion', jobId)
  },
  getHistory(): Promise<any[]> {
    return ipcRenderer.invoke('get-history')
  },
  clearHistory(): Promise<boolean> {
    return ipcRenderer.invoke('clear-history')
  },
  openPath(targetPath: string): Promise<boolean> {
    return ipcRenderer.invoke('open-path', targetPath)
  },
  onProgress(callback: (event: any, data: { jobId: string; progress: number; status: string; error?: string }) => void) {
    const subscription = (event: any, data: any) => callback(event, data)
    ipcRenderer.on('conversion-progress', subscription)
    return () => {
      ipcRenderer.off('conversion-progress', subscription)
    }
  }
})
