function financeReceiptDb() {
  if (!financeDb) {
    financeDb = new Promise((resolve,reject) => {
      const request = indexedDB.open('amori-finance-files',1);
      request.onupgradeneeded = () => request.result.createObjectStore('receipts',{keyPath:'id'});
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    }).catch(error => {
      financeDb = null;
      throw error;
    });
  }
  return financeDb;
}

async function financeFileAction(mode,action) {
  const db = await financeReceiptDb();
  return new Promise((resolve,reject) => {
    const transaction = db.transaction('receipts',mode);
    const result = action(transaction.objectStore('receipts'));
    transaction.oncomplete = () => resolve(result.result);
    transaction.onabort = () => reject(transaction.error);
    transaction.onerror = () => reject(transaction.error);
  });
}

function financePutReceipt(file,metadata) {
  return financeFileAction('readwrite',store => store.put({id:metadata.id,blob:file}));
}

function financeReadReceipt(id) {
  return financeFileAction('readonly',store => store.get(id));
}

function financeRemoveReceipts(ids) {
  if (!ids.size) return Promise.resolve();
  return financeFileAction('readwrite',store => {
    let result;
    for (const id of ids) result = store.delete(id);
    return result;
  });
}

function financeValidReceipt(file) {
  return file && file.size > 0 && file.size <= financeFileLimit && financeReceiptTypes.includes(file.type);
}

function financeBlobData(blob) {
  return new Promise((resolve,reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });
}

async function financeDownload(blob,filename) {
  const plugin = Capacitor.Plugins?.HealthDocuments;
  if (Capacitor.isNativePlatform() && plugin?.saveFileBytes) {
    const base64 = (await financeBlobData(blob)).split(',')[1];
    const result = await plugin.saveFileBytes({filename,mimeType:blob.type,base64});
    if (result?.saved) notice('Файл сохранён');
    return;
  }
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url),2000);
}

function financeReceiptIds(rows) {
  return new Set((rows ?? []).map(row => row.receipt?.id).filter(Boolean));
}

async function financeExportBackup() {
  const snapshot = {...state};
  const backup = {};
  let size = 0;
  for (const key of financeReceiptIds(snapshot.transactions)) {
    const file = await financeReadReceipt(key);
    if (!file?.blob) throw Error('Один из чеков недоступен. Проверь вложения в разделе «Операции».');
    size += Math.ceil(file.blob.size*4/3);
    if (size >= financeBackupLimit) throw Error('Чеки в копии превышают лимит 64 МБ.');
    backup[key] = await financeBlobData(file.blob);
  }
  const payload = JSON.stringify({...snapshot,financeReceiptBackup:backup});
  const blob = new Blob([payload],{type:'application/json'});
  if (blob.size > financeBackupLimit) throw Error('Размер резервной копии превышает 64 МБ.');
  await financeDownload(blob,'amori-backup-'+day()+'.json');
}

async function financeImportBackup(file) {
  if (file.size > financeBackupLimit) throw Error('Размер файла превышает 64 МБ.');
  const incoming = JSON.parse(await file.text());
  if (!incoming || !['tasks','meds','goals','journal'].every(key => Array.isArray(incoming[key]))) {
    throw Error('Неверный формат');
  }
  if (!confirm('Заменить текущие данные данными из файла?')) return;
  const {financeReceiptBackup = {},...rest} = incoming;
  const files = [];
  if (financeReceiptIds(rest.transactions).size) {
    for (const row of rest.transactions) {
      if (!row.receipt) continue;
      const encoded = Object.hasOwn(financeReceiptBackup,row.receipt.id) ? financeReceiptBackup[row.receipt.id] : null;
      const type = financeReceiptTypes.find(mime => typeof encoded === 'string' && encoded.startsWith('data:'+mime+';base64,'));
      if (!type) throw Error('В копии отсутствует вложение к операции «'+row.title+'».');
      const bytes = atob(encoded.slice(encoded.indexOf(',')+1));
      const blob = new Blob([Uint8Array.from(bytes,char => char.charCodeAt(0))],{type});
      if (!financeValidReceipt(blob)) throw Error('Некорректный файл чека.');
      row.receipt = {...row.receipt,id:id(),type};
      files.push({id:row.receipt.id,blob});
    }
  }
  if (files.length) await financeFileAction('readwrite',store => {
    let result;
    for (const item of files) result = store.put(item);
    return result;
  });
  const previous = state;
  state = {...defaults(),...rest,settings:{...defaults().settings,...rest.settings}};
  if (!save()) {
    state = previous;
    await financeRemoveReceipts(new Set(files.map(item=>item.id)));
    return;
  }
  financeRemoveReceipts(financeReceiptIds(previous.transactions)).catch(console.error);
  render();
  schedule({refreshMedication:true});
  notice('Данные восстановлены');
}

function financeResetApp() {
  const previous = state;
  state = defaults();
  if (!save()) {
    state = previous;
    return;
  }
  financeRemoveReceipts(financeReceiptIds(previous.transactions)).catch(console.error);
  render();
  schedule({refreshMedication:true});
}
