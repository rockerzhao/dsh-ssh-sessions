/** 把扁平目录数组整理成树，并生成对话框用的带层级路径列表。 */
export function buildFolderTree(folders) {
  const nodes = new Map()
  for (const folder of folders || []) {
    if (!folder || typeof folder.id !== 'string') continue
    nodes.set(folder.id, { id: folder.id, name: folder.name, parentId: folder.parentId || null, children: [] })
  }
  const roots = []
  for (const node of nodes.values()) {
    const parent = node.parentId ? nodes.get(node.parentId) : null
    if (parent && parent !== node) parent.children.push(node)
    else roots.push(node)
  }
  return roots
}

export function flattenFolders(folders) {
  const roots = buildFolderTree(folders)
  const out = []
  const walk = (nodes, depth, prefix) => {
    for (const node of nodes) {
      const label = prefix ? `${prefix} / ${node.name}` : node.name
      out.push({ id: node.id, name: node.name, depth, label })
      walk(node.children, depth + 1, label)
    }
  }
  walk(roots, 0, '')
  return out
}
