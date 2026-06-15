import fs from 'node:fs'
import path from 'node:path'
import * as XLSX from 'xlsx'

/**
 * Simple JSON to YAML converter
 */
export function jsonToYaml(obj: any, indent = 0): string {
  let yaml = ''
  const spaces = ' '.repeat(indent)
  
  if (Array.isArray(obj)) {
    for (const item of obj) {
      if (typeof item === 'object' && item !== null) {
        // Find if it has keys
        const inner = jsonToYaml(item, indent + 2).trimStart()
        yaml += `${spaces}- ${inner}`
      } else {
        yaml += `${spaces}- ${item}\n`
      }
    }
  } else if (typeof obj === 'object' && obj !== null) {
    for (const [key, value] of Object.entries(obj)) {
      if (typeof value === 'object' && value !== null) {
        yaml += `${spaces}${key}:\n${jsonToYaml(value, indent + 2)}`
      } else {
        yaml += `${spaces}${key}: ${value}\n`
      }
    }
  } else {
    yaml += `${spaces}${obj}\n`
  }
  return yaml
}

/**
 * Simple YAML to JSON parser
 */
export function yamlToJson(yaml: string): any {
  const lines = yaml.split('\n')
  const result: any = {}
  const stack: { indent: number; obj: any; key?: string }[] = [{ indent: -1, obj: result }]

  for (let line of lines) {
    const trimmed = line.trim()
    if (!trimmed || trimmed.startsWith('#')) continue

    const indent = line.length - line.trimStart().length
    
    // Determine the current parent based on indent
    while (stack.length > 1 && stack[stack.length - 1].indent >= indent) {
      stack.pop()
    }
    
    const parent = stack[stack.length - 1].obj

    if (trimmed.startsWith('-')) {
      // Array item
      const valStr = trimmed.slice(1).trim()
      if (!Array.isArray(parent)) {
        // Parent must be an array, but wait - if the stack has a key, replace parent's key value with array
        const parentContext = stack[stack.length - 1]
        if (parentContext.key && !Array.isArray(parentContext.obj[parentContext.key])) {
          parentContext.obj[parentContext.key] = []
        }
      }
      
      const arr = stack[stack.length - 1].key 
        ? stack[stack.length - 1].obj[stack[stack.length - 1].key!] 
        : parent

      if (valStr.includes(':')) {
        // Object item in array
        const [k, ...vParts] = valStr.split(':')
        const key = k.trim()
        const value = vParts.join(':').trim()
        const itemObj = { [key]: value ? parseValue(value) : {} }
        arr.push(itemObj)
        stack.push({ indent, obj: itemObj, key })
      } else {
        arr.push(parseValue(valStr))
      }
    } else if (trimmed.includes(':')) {
      const [k, ...vParts] = trimmed.split(':')
      const key = k.trim()
      const valStr = vParts.join(':').trim()

      if (valStr) {
        parent[key] = parseValue(valStr)
      } else {
        parent[key] = {}
        stack.push({ indent, obj: parent, key })
      }
    }
  }

  return result
}

function parseValue(val: string): any {
  if (val === 'true') return true
  if (val === 'false') return false
  if (val === 'null') return null
  const num = Number(val)
  if (!isNaN(num) && val !== '') return num
  // Remove wrapping quotes if present
  if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
    return val.slice(1, -1)
  }
  return val
}

/**
 * Handle conversion of Data formats (JSON, CSV, YAML).
 */
export async function convertData(
  filePath: string,
  outputPath: string,
  targetFormat: string,
  onProgress?: (p: number) => void
): Promise<void> {
  const ext = path.extname(filePath).toLowerCase()
  const target = targetFormat.toLowerCase()

  if (onProgress) onProgress(20)

  let data: any

  // Load data
  if (ext === '.json') {
    const content = await fs.promises.readFile(filePath, 'utf8')
    data = JSON.parse(content)
  } else if (ext === '.yaml' || ext === '.yml') {
    const content = await fs.promises.readFile(filePath, 'utf8')
    data = yamlToJson(content)
  } else if (ext === '.csv') {
    const workbook = XLSX.readFile(filePath)
    const firstSheet = workbook.SheetNames[0]
    data = XLSX.utils.sheet_to_json(workbook.Sheets[firstSheet])
  } else {
    throw new Error(`Unsupported data source format: ${ext}`)
  }

  if (onProgress) onProgress(60)

  // Write data in target format
  if (target === 'json') {
    await fs.promises.writeFile(outputPath, JSON.stringify(data, null, 2), 'utf8')
  } else if (target === 'yaml' || target === 'yml') {
    const yaml = jsonToYaml(data)
    await fs.promises.writeFile(outputPath, yaml, 'utf8')
  } else if (target === 'csv') {
    const workbook = XLSX.utils.book_new()
    const ws = Array.isArray(data) ? XLSX.utils.json_to_sheet(data) : XLSX.utils.json_to_sheet([data])
    XLSX.utils.book_append_sheet(workbook, ws, 'Sheet1')
    const csv = XLSX.utils.sheet_to_csv(ws)
    await fs.promises.writeFile(outputPath, csv, 'utf8')
  } else {
    throw new Error(`Unsupported data target format: ${target}`)
  }

  if (onProgress) onProgress(100)
}
