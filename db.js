// Keep the library index small even when individual animations are large.
const library = (() => {
  const db = new Promise((resolve, reject) => {
    const req = indexedDB.open('loopbox', 1);
    req.onupgradeneeded = () => {
      req.result.createObjectStore('items', {keyPath:'id'});
      req.result.createObjectStore('files');
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });

  async function run(write, operation) {
    const connection = await db;
    return new Promise((resolve, reject) => {
      const tx = connection.transaction(['items','files'], write ? 'readwrite' : 'readonly');
      tx.onabort = () => reject(tx.error || new Error('写入动图库失败'));
      const result = operation(tx.objectStore('items'), tx.objectStore('files'));
      tx.oncomplete = () => {
        resolve(result?.result);
        if (write) chrome.runtime.sendMessage({type:'changed'}).catch(() => {});
      };
    });
  }

  return {
    list: () => run(false, items => items.getAll()),
    file: id => run(false, (_, files) => files.get(id)),
    save: (meta, blob) => run(true, (items, files) => {
      const id = crypto.randomUUID();
      files.add(blob, id);
      return items.add({...meta, id, size:blob.size, created:Date.now(), favorite:false});
    }),
    update: (id, change) => run(true, items => {
      const req = items.get(id);
      req.onsuccess = () => {
        if (req.result) items.put({...req.result, ...change});
      };
    }),
    remove: id => run(true, (items, files) => {
      items.delete(id);
      files.delete(id);
    })
  };
})();
