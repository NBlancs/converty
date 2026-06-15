/// <reference types="vite-plugin-electron/electron-env" />

declare namespace NodeJS {
  interface ProcessEnv {
    /**
     * The built directory structure
     *
     * ```tree
     * ├─┬─┬ dist
     * │ │ └── index.html
     * │ │
     * │ ├─┬ dist-electron
     * │ │ ├── main.js
     * │ │ └── preload.js
     * │
     * ```
     */
    APP_ROOT: string
    /** /dist/ or /public/ */
    VITE_PUBLIC: string
  }
}

// Used in Renderer process, expose in `preload.ts`
interface Window {
  ipcRenderer: import('electron').IpcRenderer
  converty: {
    selectOutputFolder(): Promise<string | null>
    getOutputFolder(): Promise<string>
    startConversion(jobId: string, filePath: string, targetFormat: string, options: any): Promise<{ success: boolean; outputPath?: string; error?: string }>
    cancelConversion(jobId: string): Promise<boolean>
    getHistory(): Promise<any[]>
    clearHistory(): Promise<boolean>
    openPath(targetPath: string): Promise<boolean>
    onProgress(callback: (event: any, data: { jobId: string; progress: number; status: string; error?: string; outputPath?: string }) => void): () => void
  }
}
