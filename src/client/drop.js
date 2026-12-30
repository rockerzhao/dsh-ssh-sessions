function readDirectoryEntries(reader) {
  return new Promise((resolve) => {
    const all = []
    const readBatch = () => {
      reader.readEntries(
        (batch) => {
          if (!batch.length) {
            resolve(all)
            return
          }
          all.push(...batch)
          readBatch()
        },
        () => resolve(all),
      )
    }
    readBatch()
  })
}

async function walkEntry(entry, prefix, collected) {
  if (entry.isFile) {
    await new Promise((resolve) => {
      entry.file(
        (file) => {
          collected.push({ file, relativePath: prefix ? `${prefix}/${file.name}` : file.name })
          resolve()
        },
        () => resolve(),
      )
    })
    return
  }
  if (!entry.isDirectory) return
  const base = prefix ? `${prefix}/${entry.name}` : entry.name
  const children = await readDirectoryEntries(entry.createReader())
  for (const child of children) await walkEntry(child, base, collected)
}

/**
 * 把拖放事件里的文件与文件夹展开成 { file, relativePath } 列表；
 * 不支持 webkitGetAsEntry 的环境退回普通文件列表。
 */
export async function collectDroppedFiles(dataTransfer) {
  const items = dataTransfer?.items
  const entries = []
  if (items && items.length) {
    for (const item of items) {
      if (item.kind !== 'file') continue
      const entry = typeof item.webkitGetAsEntry === 'function' ? item.webkitGetAsEntry() : null
      if (entry) entries.push(entry)
    }
  }
  if (entries.length) {
    const collected = []
    for (const entry of entries) await walkEntry(entry, '', collected)
    return collected
  }
  return Array.from(dataTransfer?.files || []).map((file) => ({ file, relativePath: file.name }))
}
