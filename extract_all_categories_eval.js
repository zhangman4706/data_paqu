(async () => {
  const response = await fetch('/p-api/exa-auth/v2/get_seller_tree_v2', {
    method: 'GET',
    headers: {
      accept: 'application/json, text/plain, */*',
      'x-o3-app-name': 'exa-ui',
      'x-o3-app-version': 'release/EXAE-1782',
      'x-o3-language': 'zh-Hans',
    },
    credentials: 'include',
  });

  const json = await response.json();
  const roots = Object.values(json.result || {});
  const out = [];
  const seen = new Set();

  function values(object) {
    return Object.values(object || {});
  }

  function walk(node, rootName, path) {
    const children = values(node.nodes);
    const categoryName = String(node.descriptionCategoryName || '').trim();
    const typeName = String(node.descriptionTypeName || '').trim();
    const typeId = String(node.descriptionTypeId || '').trim();
    const categoryId = String(node.descriptionCategoryId || '').trim();
    const nextPath = categoryName ? [...path, categoryName] : path;

    if (typeId && typeId !== '0') {
      const key = typeId;
      if (!seen.has(key)) {
        seen.add(key);
        out.push({
          id: typeId,
          categoryId,
          rootName,
          name: typeName || categoryName,
          categoryName,
          path: nextPath,
          isFashion: Boolean(node.isFashion),
        });
      }
    }

    for (const child of children) walk(child, rootName, nextPath);
  }

  for (const root of roots) {
    const rootName = String(root.descriptionCategoryName || '').trim();
    walk(root, rootName, []);
  }

  out.sort((a, b) => {
    const root = a.rootName.localeCompare(b.rootName, 'zh-CN');
    if (root) return root;
    return a.name.localeCompare(b.name, 'zh-CN');
  });

  return {
    count: out.length,
    roots: [...new Set(out.map((item) => item.rootName))],
    dryFood: out.filter((item) => item.name.includes('干粮') || item.categoryName.includes('干粮') || item.path.join('/').includes('干粮')),
    categories: out,
  };
})()
