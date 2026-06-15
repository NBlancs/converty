# Converty

Converty is a privacy-first, offline desktop file converter built with Electron, React, Vite, and TypeScript. It allows users to convert files locally on their machine without uploading any data to external servers.

## Features

* **Documents**:
  * Convert PDF to Word (DOCX) and plain text (TXT).
  * Convert Word (DOCX, ODT, RTF, TXT) to PDF, HTML, and Markdown.
* **Spreadsheets & Data**:
  * Convert Excel (XLSX, CSV) to JSON, CSV, and HTML.
  * Bidirectional conversion between JSON, YAML, and CSV.
* **Images**:
  * Convert and compress common image formats (PNG, JPG, WEBP, AVIF, TIFF, GIF, BMP, HEIC).
  * Option to preserve EXIF metadata and adjust quality.
* **Video & Audio**:
  * Convert between media formats (MP4, MKV, WebM, MOV, AVI, MP3, WAV, OGG, FLAC, AAC, M4A).
  * Extract audio from video files.
  * Convert video segments to animated GIFs.
* **Archives**:
  * Compress files and directories into ZIP or TAR formats.
  * Extract ZIP files locally.

---

## Prerequisites

* **Node.js**: Version 18.0 or higher is required.
* **LibreOffice (Optional)**: To convert office documents (like `.docx` or `.xlsx`) to PDF, LibreOffice must be installed on the system. The application will automatically check for its presence in standard directories (e.g., `C:\Program Files\LibreOffice`).

## Installation (Standard Users)

To download and install the pre-compiled application on your Windows machine:

1. Navigate to the **Releases** section on the GitHub repository page.
2. Download the latest setup executable (e.g., `Converty-Windows-1.0.1-Setup.exe`).
3. Double-click the downloaded file. The application will install automatically and launch without requiring administrative privileges.

---

## Getting Started

### Installation

Clone the repository and install the dependencies:

```bash
npm install
```

### Run in Development Mode

To start the Vite development server and launch the Electron application:

```bash
npm run dev
```

---

## Building and Packaging

To compile the TypeScript, bundle frontend assets with Vite, and pack the application into a standalone Windows installer (.exe):

```bash
npm run build
```

The output installer will be created under the `release/1.0.1/` directory (e.g., `Converty-Windows-1.0.1-Setup.exe`).

> [!NOTE]
> The build configuration is set up as a **One-Click Installer**. When users run the setup executable, the application installs silently to the user's local directory (`%LOCALAPPDATA%\Programs\Converty`) without requiring administrator privileges or showing complex configuration dialogs.

---

## Architecture & Configuration

### Packaged Binaries & ASAR Unpacking

Electron packages source files into a read-only archive (`app.asar`). Since the Windows kernel cannot run executables (such as the FFmpeg binary inside `ffmpeg-static`) directly from a zipped archive, this project uses ASAR unpacking.

> [!IMPORTANT]
> The configuration in `electron-builder.json5` is defined to unpack binaries:
> ```json
> "asarUnpack": [
>   "**/node_modules/ffmpeg-static/**/*",
>   "**/node_modules/sharp/**/*"
> ]
> ```
> The application code dynamically redirects process execution from `app.asar` to the `app.asar.unpacked` folder at runtime to ensure compatibility.

---

## Security Model

Converty is designed with strict desktop security policies:

* **Command Injection Protection**: All document and media conversions use `execFile` or `spawn` rather than shell commands (`exec`). This prevents command injection vulnerabilities when converting files with malicious characters in their filenames.
* **Renderer Isolation**: The frontend browser window runs with `nodeIntegration: false` and `contextIsolation: true`. It cannot access the file system or run operating system commands directly. All operations are bridged through a secure IPC interface in the preload script.
* **Local Data Directory**: Configuration settings and conversion history are stored locally in the platform's safe user application data folder (`%APPDATA%\converty`), preventing write permission issues.
