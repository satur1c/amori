function qrToken(task) {
  if (!task.qrToken) {
    task.qrToken = 'AMORI:'+id()+':'+id();
    save();
  }
  return task.qrToken;
}

let qrSession;

function stopQr() {
  if (!qrSession) return;
  const session = qrSession;
  qrSession = null;
  clearTimeout(session.timer);
  session.stream?.getTracks().forEach(track => track.stop());
}

async function scanTaskQr(task,area,confirmCode) {
  if (!area || qrSession) return;
  const status = area.querySelector('[data-qr-status]');
  if (!navigator.mediaDevices?.getUserMedia || !window.decodeAMORIQr) {
    status.textContent = 'Камера недоступна на этом устройстве.';
    return;
  }

  const session = qrSession = {};
  status.textContent = 'Открываем камеру…';
  let stream;
  try {
    stream = await navigator.mediaDevices.getUserMedia({video:{facingMode:{ideal:'environment'}},audio:false});
    if (qrSession !== session || !area.isConnected) {
      stream.getTracks().forEach(track => track.stop());
      return;
    }
    session.stream = stream;
    const video = document.createElement('video');
    video.muted = true;
    video.playsInline = true;
    video.srcObject = stream;
    area.prepend(video);
    await video.play();
    status.textContent = 'Наведи камеру на распечатанный код этого дела.';

    const canvas = document.createElement('canvas');
    const context = canvas.getContext('2d',{willReadFrequently:true});
    const expected = qrToken(task);
    const check = () => {
      if (qrSession !== session) return;
      if (!area.isConnected) return stopQr();
      if (video.readyState >= 2 && video.videoWidth) {
        const scale = Math.min(1,800/Math.max(video.videoWidth,video.videoHeight));
        canvas.width = Math.round(video.videoWidth*scale);
        canvas.height = Math.round(video.videoHeight*scale);
        context.drawImage(video,0,0,canvas.width,canvas.height);
        const frame = context.getImageData(0,0,canvas.width,canvas.height);
        const code = window.decodeAMORIQr(frame.data,frame.width,frame.height,{inversionAttempts:'dontInvert'});
        if (code?.data === expected && task.qrToken === expected) {
          stopQr();
          confirmCode();
          return;
        }
        if (code) status.textContent = 'Это код другого дела. Попробуй нужную карточку.';
      }
      session.timer = setTimeout(check,250);
    };
    check();
  } catch {
    if (qrSession !== session) return;
    stopQr();
    area.querySelector('video')?.remove();
    status.textContent = 'Камера не открылась. Проверь разрешение AMORI на доступ к камере.';
  }
}

function qrTasks() {
  return state.tasks.filter(task => task.guide?.mode === 'qr');
}

function qrSetMode(task,enabled) {
  const guide = guideConfig(task);
  task.guide = {...guide,mode:enabled ? 'qr' : 'steps'};
}

function qrSettings(open = false) {
  const tasks = state.tasks.filter(task => task.enabled || task.guide?.mode === 'qr');
  const categories = [...new Set(tasks.map(task => task.category || 'Дом'))];
  return `<details class="card qr-settings" ${open ? 'open' : ''}>
    <summary>QR-коды для дел · ${qrTasks().length}</summary>
    <p class="note">Выбери категории или отдельные дела. Подтверждение камерой появится после таймера.</p>
    ${categories.map(category => {
      const group = tasks.filter(task => (task.category || 'Дом') === category);
      const all = group.every(task => task.guide?.mode === 'qr');
      return `<details class="qr-category" data-qr-group="${safe(category)}">
        <summary>${safe(category)} · ${group.filter(task => task.guide?.mode === 'qr').length}/${group.length}</summary>
        <button class="secondary" data-qr-category="${safe(category)}">${all ? 'Снять выбор со всей категории' : 'Выбрать всю категорию'}</button>
        ${group.map(task => `<div class="qr-task-setting">
          <label><input type="checkbox" data-qr-select="${safe(task.id)}" ${task.guide?.mode === 'qr' ? 'checked' : ''}> ${safe(task.title)}</label>
          ${task.guide?.mode === 'qr' ? `<label class="planner-field">Куда приклеить
            <input data-qr-location="${safe(task.id)}" maxlength="80" placeholder="Например, у раковины" value="${safe(task.qrLocation || '')}">
          </label>` : ''}
        </div>`).join('')}
      </details>`;
    }).join('')}
    <button class="primary galaxy-wide" data-qr-export ${qrTasks().length ? '' : 'disabled'}>Скачать лист QR-кодов в PDF</button>
  </details>`;
}

function qrRefreshSettings() {
  const panel = $('.qr-settings');
  const opened = new Set([...panel.querySelectorAll('[data-qr-group][open]')].map(group => group.dataset.qrGroup));
  panel.outerHTML = qrSettings(true);
  for (const group of document.querySelectorAll('[data-qr-group]')) group.open = opened.has(group.dataset.qrGroup);
}

function qrCanvas(tasks) {
  const canvas = document.createElement('canvas');
  canvas.width = 1240;
  canvas.height = 1754;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#fff';
  ctx.fillRect(0,0,canvas.width,canvas.height);
  ctx.fillStyle = '#111';
  ctx.font = 'bold 36px sans-serif';
  ctx.fillText('AMORI · QR-коды для дел',64,84);

  const cols = tasks.length <= 12 ? 3 : tasks.length <= 24 ? 4 : 6;
  const rows = Math.ceil(tasks.length/cols);
  const width = Math.floor((canvas.width-128)/cols);
  const height = Math.min(Math.floor((canvas.height-198)/rows),width+45);
  for (const [index,task] of tasks.entries()) {
    const x = 64+(index%cols)*width;
    const y = 116+Math.floor(index/cols)*height;
    ctx.strokeStyle = '#888';
    ctx.setLineDash([6,5]);
    ctx.strokeRect(x,y,width,height);
    const matrix = window.QRCode.create(qrToken(task),{errorCorrectionLevel:'M'}).modules;
    const pixel = Math.floor(Math.min(width-16,height-64)/(matrix.size+8));
    const size = pixel*(matrix.size+8);
    const left = Math.round(x+(width-size)/2)+4*pixel;
    const top = y+6+4*pixel;
    for (let row=0; row<matrix.size; row++) {
      for (let col=0; col<matrix.size; col++) {
        if (matrix.get(row,col)) ctx.fillRect(left+col*pixel,top+row*pixel,pixel,pixel);
      }
    }
    ctx.textAlign = 'center';
    ctx.font = 'bold '+(cols === 6 ? 15 : 20)+'px sans-serif';
    ctx.fillText(task.title,x+width/2,y+size+23,width-14);
    ctx.font = (cols === 6 ? 13 : 17)+'px sans-serif';
    ctx.fillText(task.qrLocation || task.category || 'Дом',x+width/2,y+size+43,width-14);
  }
  return canvas;
}

async function exportQrSheet() {
  const tasks = qrTasks();
  if (!tasks.length || !window.AMORIPdf || !window.QRCode) return;
  const pdf = new window.AMORIPdf({format:'a4',compress:true});
  for (let offset=0; offset<tasks.length; offset+=36) {
    if (offset) pdf.addPage();
    pdf.addImage(qrCanvas(tasks.slice(offset,offset+36)),'PNG',0,0,210,297);
  }
  const filename = 'AMORI-QR.pdf';
  const plugin = Capacitor.Plugins?.HealthDocuments;
  if (Capacitor.isNativePlatform() && plugin?.savePdfBytes) {
    const base64 = pdf.output('datauristring').split(',')[1];
    const result = await plugin.savePdfBytes({filename,base64});
    if (result?.saved) notice('PDF с QR-кодами сохранён');
  } else pdf.save(filename);
}

function installQr() {
  document.addEventListener('change',event => {
    const data = event.target.dataset;
    if (data.qrSelect) {
      const task = state.tasks.find(item => item.id === data.qrSelect);
      if (!task) return;
      qrSetMode(task,event.target.checked);
      save();
      qrRefreshSettings();
      [...document.querySelectorAll('[data-qr-select]')].find(input => input.dataset.qrSelect === task.id)?.focus();
    } else if (data.qrLocation) {
      const task = state.tasks.find(item => item.id === data.qrLocation);
      if (task) {
        task.qrLocation = event.target.value.trim();
        save();
      }
    }
  });
  document.addEventListener('click',event => {
    const button = event.target.closest('button');
    if (!button) return;
    const data = button.dataset;
    if (data.qrOpen !== undefined) {
      const panel = $('.qr-settings');
      if (panel) {
        panel.open = true;
        panel.scrollIntoView({block:'start'});
      }
    } else if (data.qrCategory) {
      const group = state.tasks.filter(task => (task.category || 'Дом') === data.qrCategory &&
        (task.enabled || task.guide?.mode === 'qr'));
      const enable = group.some(task => task.guide?.mode !== 'qr');
      for (const task of group) qrSetMode(task,enable);
      save();
      qrRefreshSettings();
      [...document.querySelectorAll('[data-qr-category]')].find(control => control.dataset.qrCategory === data.qrCategory)?.focus();
    } else if (data.qrExport !== undefined) {
      button.disabled = true;
      exportQrSheet().catch(() => notice('Не удалось создать PDF')).finally(() => {button.disabled = false;});
    }
  });
}
