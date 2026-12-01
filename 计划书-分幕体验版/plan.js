(() => {
  "use strict";
  const $ = selector => document.querySelector(selector);
  const $$ = selector => [...document.querySelectorAll(selector)];
  const zoneNames = {A:"南坡草地", B:"风车草坡", C:"小溪草地"};
  const animals = {dog:"犬",cat:"猫",rabbit:"兔"};
  const examples = {
    "A-02":{name:"栗子",species:"cat",epitaph:"午后的窗边，永远给你留着。", story:["初到家，在纸箱里睡了一个下午。","后来，每个晴天都在窗边找最暖的位置。"]},
    "A-08":{name:"山竹",species:"rabbit",epitaph:"莴苣已经洗好，风也是。",story:["最喜欢把小毯子拱成一座山。"]},
    "B-04":{name:"小满",species:"dog",epitaph:"每一次散步，都绕一点远路。",story:["第一次一起出门，它在门口等了很久。","后来去过海边，浪花追上来时，它跳了起来。","最后一次散步，我们在长椅上多坐了一会儿。"]},
    "B-09":{name:"橘子",species:"cat",epitaph:"你来了之后，家里总有阳光。",story:["搬家那天，它第一个选好了窗台。"]},
    "C-06":{name:"豆包",species:"dog",epitaph:"溪边还有我们最喜欢的位置。",story:["第一次追球，一直守到球自己停下来。"]}
  };
  const storageKey = "pet-paradise.plan-demo.v1";
  const empty = () => ({homes:{}, gestures:{}});
  let storageAvailable = true;
  let saved = empty();
  try {
    saved = JSON.parse(localStorage.getItem(storageKey) || "null") ?? empty();
    if (!saved.homes || !saved.gestures) saved = empty();
  } catch {
    storageAvailable = false;
    saved = empty();
  }
  const persist = () => {
    try { localStorage.setItem(storageKey,JSON.stringify(saved)); }
    catch { storageAvailable = false; }
  };
  const record = plot => Object.hasOwn(examples,plot) ? examples[plot] : saved.homes[plot];
  const gesturesFor = plot => saved.gestures[plot] ??= {flowers:0,lit:false,messages:[]};
  const escapeHtml = value => String(value ?? "").replace(/[&<>"']/g,character => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[character]));
  const pressed = (selector, key, value) => $$(selector).forEach(button => button.setAttribute("aria-pressed", String(button.dataset[key] === value)));
  const status = message => { $("#scene-status").textContent = message; };

  const journeys = {
    create:["从一张照片，到一间有地址的小屋","主路径从本地档案和一张照片开始，预览抠图及生成形象，再填写基本信息、补充照片视频、留一句话并确认门牌。地图也可直接选址，先保存名字，稍后再补模型。","去地图选址","map"],
    remember:["回到那间亮着灯的小屋","旋转模型，切换原色、石膏和铜像。翻看相片和视频，沿时间线回忆它的一生，也可点灯、送花、留言。相伴时长和纪念日静静显示在门牌旁。","看看小满的小屋","memorial"],
    visit:["留一点时间，和它待一会儿","首期把原版的摸头、喂食、睡觉和变声复读做进近景 3D 陪伴。此处可点地面引导它走近，喂食，或让它趴下睡觉。","试试三维草地","yard"],
    meet:["带一只宠物去公共草地","公共草地供后续评估。可以从同一浏览器的标签页原型开始，体验带宠物散步、靠近门牌进屋，再决定是否投入跨设备同场。","查看空间设计","spatial"]
  };
  function showJourney(key) {
    pressed("[data-journey]","journey",key);
    const [title,body,label,action] = journeys[key];
    $("#journey-panel").innerHTML = `<h3>${title}</h3><p>${body}</p><button type="button" class="button" id="journey-action">${label}</button>`;
    $("#journey-action").onclick = () => {
      if (action === "memorial") openMemorial("B-04");
      if (action === "map") $("#atlas").scrollIntoView();
      if (action === "yard") $("#companionship").scrollIntoView();
      if (action === "spatial") { showTech("spatial"); $("#blueprint").scrollIntoView(); }
    };
  }
  $$("[data-journey]").forEach(button => button.onclick = () => showJourney(button.dataset.journey));
  showJourney("create");

  const tech = {
    baseline:{
      title:"以实际发布包为交付基线",
      intro:"对照发布包.zip 内的页面入口、脚本和功能说明。保留原版可用的本地流程，优先升级陪伴体验。",
      parts:[
        ["已经交付 · 照片建屋","发布包包含 36 个固定门牌、本地档案、一张照片生成形象、三步建屋和小屋资料。页面将抠图与生成的二维形象并排呈现，用户自行确认猫、犬或兔。小屋保留生平、日期、媒体、门牌证、花灯与留言。"],
        ["已经交付 · 二维陪伴","实际入口加载 petplay.js，使用 Canvas 2D。点击头、肚子、爪子和尾巴触发不同反馈，可喂食、睡觉、换成抠图照片或按照片重做。按住说话时由浏览器录音，松开后在本地加速回放。"],
        ["升级顺序 · 先做近景 3D","包内计划书的演进记录将玩法改为近景陪伴，实际入口与之吻合。首期以近景触碰和轻量反馈为主，二维形象继续可用。投球和走动作为私家草地试验，公共草地和同场同步放到后续验证。"],
        ["交接 · 带上原来的回忆","原版可从关于页导出完整备份。新版需要验证原始门牌、日期、媒体、透明抠图、花灯与留言的导入和回读，再切换到新版存储。包内可通过 start.cmd 启动本地服务，便于回归测试存储及麦克风。"]
      ]
    },
    architecture:{
      title:"沿用八个入口，逐步扩展 3D",
      intro:"原版路由和旧门牌继续可访问。照片生成和陪伴页承担首期的 3D 升级。",
      parts:[
        ["信息架构 · 保留八个入口","首页（#/）引导认领和回访。乐园（#/garden）浏览 36 席。登录（#/login）保留本地名字与头像。开始（#/start）保留照片抠图与形象预览，逐步加入 3D 工坊能力。小屋（#/memorial/:id）载入回忆与模型。相伴（#/play/:id）承载触碰、语音复读和日常动作。建屋（#/create）提供三步向导。关于（#/about）保留备份、恢复和隐私说明。"],
        ["门牌与回忆 · 结构数据","兼容发布包的 windmillpark.v2 纪念资料、windmillpark.user 本地档案和 windmill-park-backup v1。小屋记录包含永久门牌、名字与品种、出生与离开日期、形象参数、寄语、时间线、媒体索引、封面、花灯和留言。区划由 3 × 12 席生成。正式版将门牌占用与小屋写入放进同一 IndexedDB 事务并建立唯一门牌索引，以处理多标签页并发。旧数据迁移先校验并保留原备份，成功后切换读源。"],
        ["媒体与网格 · 按需读取","沿用 IndexedDB 存照片、视频和重建网格，页面按需创建并回收对象 URL。照片压缩目标为长边 1600 像素，视频保留原文件并在入库前试读时长和解码。媒体索引、封面和文件用事务更新，删除封面时顺延到下一张可用照片。正式版提供包含媒体和模型的本地导出与冲突预览导入。"],
        ["回访信息 · 温和呈现","使用日期字段计算相伴时长、离开天数与下一纪念日，按设备本地日历处理闰日和日期边界。未知日期允许留空。小屋内展示这些信息，纪念日首期不做主动通知。"]
      ]
    },
    pipeline:{
      title:"三条建模路径，共用一个模型入口",
      intro:"先让用户得到一只有辨识度的模型，再由用户自己决定是否投入更多照片与时间。",
      parts:[
        ["照片拟合 · 从二维形象到三维参数","先保留发布包的单图裁边、抠图、毛色和花纹建议，继续并排显示抠图与生成形象。把建议值应用到猫、犬或兔的 3D 骨架，支持体型、毛色、纯色／奶牛／虎斑／白袜花纹、项圈及三种材质。用户可确认物种、手调细节和切回旧形象。"],
        ["轮廓重建 · 浏览器内","需要正面和至少一个侧面，可再加背面和另一侧。统一裁切比例，预览轮廓掩膜和拍摄角度。沿用体素轮廓求交、闭运算、Surface Nets 和顶点取色流程，并放入 Worker。遮挡、细部和凹陷还原受拍摄条件限制，失败时保留上次模型。"],
        ["单图重建 · 可选本机服务","工坊可探测用户明确启用的本机 TripoSR 服务，成功后展示单图入口。请求失败、超时或服务离线后显示人工调参和四视图选项。单图背面属于算法推断，确认页允许环视和取消替换。正式版不主动向外部服务发送照片。"],
        ["统一资产 · 下一阶段","三条来源统一输出模型描述，包含来源、比例、朝向、边界盒和可动画能力。兼容旧版 pos／nor／col 网格，计划采用 glTF 作为交换格式。可装配的参数模型承担分部件动作。静态扫描网格进入小屋展台，草地可选对应参数化替身。原稿耗时来自旧原型，重做后按固定样本和设备重新记录。"]
      ]
    },
    spatial:{
      title:"同一个乐园，三种观看尺度",
      intro:"地图负责定位，模型台负责细看，草地负责相伴。当前页面提供三个实时 3D 概念场景。",
      parts:[
        ["模型台 · 小屋与工坊共享","轨道相机支持鼠标拖拽、键盘、滚轮与双指缩放，提供复位。三维视图可切换原色、石膏、铜像。模型资源按需加载，同一模型在小屋和工坊复用缓存。"],
        ["近景陪伴 · 触碰、喂食与语音","为头、肚子、爪子、尾巴配置独立点击区域和相应的表情、姿势、声效，并提供可用键盘触发的按钮。保留喂食、睡觉、唤醒和照片模式。按住说话继续用 MediaRecorder 采集、松开后本地变速播放；明确显示录音状态，释放麦克风轨道，离页即停止，音频不落盘。拒绝权限或录制失败后，触碰和静音玩法仍可操作。"],
        ["私家草地 · 轻量探索","先验证点地面引导、过来、坐下、摸摸、投球、喂食和睡觉。跟随、转圈、拾回与第三人称控制按试玩反馈取舍。状态机为指令设置反馈及短暂优先级，退出场景后回收输入和帧循环。"],
        ["公共草地 · 后续验证","先用 BroadcastChannel 验证同源标签页的房间体验，按固定频率同步位置与朝向，用序号和心跳管理状态。门牌入口与同行宠物切换可沿用私家草地交互。跨设备经账号、授权和数据同步评估后再引入 WebSocket。"],
        ["现实时间 · 灯光与景深","演示按本地时间平滑切换早上、上午、中午、下午、黄昏、傍晚和深夜。每段光照都有独立的太阳角度、雾、窗灯和水面变化。悬停小屋提亮暖窗，鼠标经过桥面激起波纹，点击小屋可推近镜头并开门。滚动进入地图时，三维视角抬升为俯视，三片草地上的门牌随之出现。"],
        ["场景性能 · 调度和降级","可见时更新场景，离屏或标签页后台时暂停。远景使用低细节网格并合并重复对象，近景再按需加载。WebGL 不可用时仍可使用二维地图、照片与时间线。减少动态效果模式下停止常驻动画，保留手动旋转与操作结果。"]
      ]
    },
    quality:{
      title:"隐私、失败恢复与验收",
      intro:"计划书演示与正式数据使用独立命名空间，首期正式产品数据也保存在当前设备。",
      parts:[
        ["本地优先 · 数据生命周期","首期无账号和外部媒体上传。设立空间占用提示，写入失败时说明原因并保留当前草稿。IndexedDB 无法打开时可临时预览，明确告知关闭后丢失。导出与迁移覆盖清浏览器数据及换设备等恢复场景。"],
        ["无障碍 · 输入与反馈","所有门牌和操作使用可聚焦控件，按 Enter／空格激活。弹层支持 Esc 关闭并恢复焦点，花灯和建屋结果用可读状态提示。验证键盘全流程、触控、低动态模式与文字对比。日期和状态使用文字同步表达。"],
        ["可靠性 · 验收用例","逐区核对 12 席和门牌唯一性，模拟两个标签同时认领。从发布包制作含照片、视频、透明抠图和留言的备份，迁移后核对门牌、封面、时间线并刷新回读。测试文件损坏、视频无法解码、配额不足、录音拒权或中途退出、模型超时与 WebGL 关闭。"],
        ["性能 · 可量化目标","用普通集显电脑与中端移动设备各选一台作为基线，测冷启动、互动反馈、相机和草地帧率。首屏 3 秒可操作与草地稳定 30 FPS 为验收目标，等确认设备和样本后记录 p95 与测试结果。"],
        ["扩展 · 明确前置条件","多端需要账号、数据库和对象存储，跨设备同场再引入房间服务。共用留言前应完成审核、举报与封存。重建规模扩大后引入 GPU 异步任务队列、超时降级与 glTF 缓存。邮件、短信或推送依赖用户授权和通知通道。"]
      ]
    }
  };
  const techParts = entry => entry.parts.map(([title,body],index)=>`<details ${index === 0 ? "open" : ""}><summary>${title}</summary><p>${body}</p></details>`).join("");
  function showTech(key) {
    pressed("[data-tech]","tech",key);
    const {title,intro} = tech[key];
    $("#tech-panel").innerHTML = `<h3>${title}</h3><p class="tech-intro">${intro}</p>${techParts(tech[key])}`;
  }
  $$("[data-tech]").forEach(button => button.onclick = () => showTech(button.dataset.tech));
  showTech("baseline");
  $("#print-tech").innerHTML = [
    ...Object.values(journeys).map(([title,body])=>`<article><h3>${title}</h3><p>${body}</p></article>`),
    ...Object.values(tech).map(({title,intro,parts})=>`<article><h3>${title}</h3><p>${intro}</p>${parts.map(([head,body])=>`<p><strong>${head}</strong>　${body}</p>`).join("")}</article>`)
  ].join("");

  const milestones = [
    ["首期底座","安家与回访闭环","沿用本地档案和照片建屋，交付固定门牌、媒体管理与回忆小屋。以原发布包导出的旧备份贯通导入、门牌冲突处理、写入失败恢复和刷新回读。"],
    ["三维体验","把相伴做成日常","交付模型台、照片参数拟合和近景 3D 互动。对照原包验收四个触碰部位、喂食、睡觉、静音和按住说话。三种物种均可用触控及键盘操作，低动态与录音拒权后仍可正常回访。"],
    ["本地增强","照片还原与草地探索","以同一批照片评估浏览器四视图重建和可选本机单图重建。通过原型验证私家草地是否增加回访意愿，再评估同源标签页同场、会话离场和同行宠物切换。"],
    ["跨端扩展","在设备之间延续回忆","先决定用户授权和媒体同步范围，再推进账号迁移、跨端同场和可选提醒。用户可以预览迁移冲突并获知同步状态，公共内容具备审核与举报入口后再开放。"]
  ];
  $("#milestones").innerHTML = milestones.map(([tag,title,body],i)=>`<details ${i === 0 ? "open" : ""}><summary><span class="phase">${tag}</span>${title}</summary><p>${body}</p></details>`).join("");
  $("#print-plan").onclick = () => window.print();
  let printStates;
  window.addEventListener("beforeprint",() => {
    printStates = $$("#milestones details").map(details => details.open);
    $$("#milestones details").forEach(details => { details.open = true; });
  });
  window.addEventListener("afterprint",() => {
    if (printStates) $$("#milestones details").forEach((details,i) => { details.open = printStates[i]; });
  });

  let zone = "B";
  let selected = "B-04";
  function renderPlots(preview = true) {
    pressed("[data-zone]","zone",zone);
    const ids = Array.from({length:12},(_,i)=>zone+"-"+String(i+1).padStart(2,"0"));
    $("#plots").innerHTML = ids.map(id => {
      const pet = record(id);
      const name = pet ? `，${pet.name}的小屋` : "，空位";
      return `<button type="button" class="plot ${pet ? "occupied" : ""}" data-plot="${id}" aria-label="${id}${escapeHtml(name)}" aria-pressed="${id === selected}"><span aria-hidden="true">${pet ? "⌂" : "·"}</span>${id}</button>`;
    }).join("");
    $("#zone-count").textContent = `${ids.filter(id=>record(id)).length} / 12 已安家`;
    if (preview) showPlot(selected);
  }
  function showPlot(id) {
    selected = id;
    parkScene?.selectPlot(id);
    pressed("[data-plot]","plot",id);
    const pet = record(id);
    $("#plot-preview").innerHTML = `<p class="address">${id} · ${zoneNames[zone]}</p><h3>${pet ? escapeHtml(pet.name)+"的小屋" : "一个待认领的门牌"}</h3><p>${pet ? escapeHtml(pet.epitaph || "这里收着它的回忆。") : "建屋完成后，宠物的回忆和这块门牌会一直放在一起。"}</p><button class="button primary" id="plot-action" type="button">${pet ? "进入小屋" : "试建小屋"}</button>`;
    $("#plot-action").onclick = () => pet ? openMemorial(id) : openWizard(id);
  }
  $$("[data-zone]").forEach(button => button.onclick = () => {
    zone = button.dataset.zone;
    selected = zone + ({A:"-02",B:"-04",C:"-06"}[zone]);
    renderPlots();
  });
  $("#plots").onclick = e => {
    const button = e.target.closest("[data-plot]");
    if (button) showPlot(button.dataset.plot);
  };

  const dialog = $("#dialog"), dialogContent = $("#dialog-content");
  let dialogOpener;
  let scenicMemorial = false;
  function openDialog() {
    if (dialog.open) return;
    dialogOpener = document.activeElement;
    dialog.showModal();
  }
  dialog.addEventListener("close", () => {
    if (scenicMemorial) {
      scenicMemorial = false;
      parkScene?.leave();
      if (!$("#visit-home").closest("[inert]")) $("#visit-home").focus({preventScroll:true});
    } else if (dialogOpener?.isConnected && !dialogOpener.hidden) dialogOpener.focus();
    else $("#plot-action")?.focus();
  });
  function openMemorial(id) {
    const pet = record(id), mark = gesturesFor(id);
    dialogContent.innerHTML = `<article class="dialog-card"><p class="eyebrow"><span></span> ${id} · ${Object.hasOwn(examples,id) ? "示例小屋" : "演示小屋"}</p><h3 id="modal-title">${escapeHtml(pet.name)}的小屋</h3>
      <div class="memorial-banner ${mark.lit ? "lit" : ""}" id="memorial-banner">${escapeHtml(pet.epitaph || "在这里，给回忆留一盏灯。")}</div>
      <div class="dialog-actions"><button class="button" type="button" id="flower">送花 · ${mark.flowers}</button><button class="button" type="button" id="lamp" aria-pressed="${mark.lit}">${mark.lit ? "灯已点亮" : "为它点灯"}</button><button class="button" type="button" id="pet-model">查看模型</button></div>
      <p id="gesture-status" role="status"></p>
      <details open><summary>它的一生</summary>${pet.story.length ? pet.story.map(note=>`<p>${escapeHtml(note)}</p>`).join("") : "<p>留给未来慢慢补齐。</p>"}</details>
      <details><summary>留言墙</summary><ul class="message-list" id="messages"></ul>
      <form id="message-form"><label>给它留一句话<input required maxlength="80" name="message"></label><button class="button primary" type="submit">留下这句话</button></form></details></article>`;
    openDialog();
    const showMessages = () => {
      $("#messages").innerHTML = mark.messages.length ? mark.messages.map(message => `<li>${escapeHtml(message)}</li>`).join("") : "<li>这里还没有留言。</li>";
    };
    const confirm = text => {
      persist();
      $("#gesture-status").textContent = storageAvailable ? text : text+" 当前浏览器只保留本次会话。";
    };
    showMessages();
    $("#flower").onclick = e => {
      mark.flowers++;
      e.currentTarget.textContent = "送花 · "+mark.flowers;
      confirm("一朵花放在了门边。");
    };
    $("#lamp").onclick = e => {
      mark.lit = !mark.lit;
      e.currentTarget.textContent = mark.lit ? "灯已点亮" : "为它点灯";
      e.currentTarget.setAttribute("aria-pressed",mark.lit);
      $("#memorial-banner").classList.toggle("lit",mark.lit);
      confirm(mark.lit ? "小屋的灯亮了。" : "小屋的灯熄了。");
    };
    $("#pet-model").onclick = () => {
      $("#species").value = pet.species;
      updatePetOption("species",pet.species);
      dialog.close();
      $("#workshop").scrollIntoView();
    };
    $("#message-form").onsubmit = e => {
      e.preventDefault();
      const input = e.currentTarget.elements.message;
      const message = input.value.trim();
      if (!message) { input.setCustomValidity("写一句话再提交"); input.reportValidity(); return; }
      mark.messages.unshift(message);
      input.value = "";
      showMessages();
      confirm("这句话留在了小屋。");
    };
    $("#message-form input").oninput = e => e.currentTarget.setCustomValidity("");
  }

  let previewUrl;
  const clearPreview = () => {
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    previewUrl = undefined;
  };
  dialog.addEventListener("close",clearPreview);
  function openWizard(id) {
    const draft = {name:"", species:"dog", epitaph:"", story:[]};
    let step = 0;
    let previewKind;
    const names = ["基本信息","照片与影像","模型与一句话"];
    function render() {
      const steps = names.map((name,i)=>`<li ${step === i ? 'aria-current="step"' : ""}>${name}</li>`).join("");
      const fields = [
        `<label>宠物名字<input name="name" required maxlength="18" value="${escapeHtml(draft.name)}"></label><label>物种<select name="species">${Object.entries(animals).map(([key,name]) => `<option value="${key}" ${key === draft.species ? "selected" : ""}>${name}</option>`).join("")}</select></label>`,
        `<label>预览照片或视频（选填）<input id="media-input" type="file" accept="image/*,video/*"></label><p>演示仅在打开小屋向导时预览附件。</p><div id="media-preview"></div>`,
        `<p>${escapeHtml(draft.name)} · ${animals[draft.species]} · 参数模型</p><label>留一句话（选填）<textarea name="epitaph" rows="2" maxlength="72">${escapeHtml(draft.epitaph)}</textarea></label>`
      ];
      dialogContent.innerHTML = `<article class="dialog-card"><p class="eyebrow"><span></span> ${id} · 建屋演示</p><h3 id="modal-title">${names[step]}</h3><ol class="steps">${steps}</ol><form id="wizard-form">${fields[step]}<div class="dialog-actions">${step ? '<button class="button" type="button" id="back-step">上一步</button>' : ""}<button class="button primary" type="submit">${step < 2 ? "下一步" : "保存演示小屋"}</button></div><p id="wizard-status" role="status"></p></form></article>`;
      openDialog();
      const form = $("#wizard-form");
      function readForm() {
        const data = new FormData(form);
        if (step === 0) { draft.name = data.get("name").trim(); draft.species = data.get("species"); }
        if (step === 2) draft.epitaph = data.get("epitaph").trim();
      }
      if (step) $("#back-step").onclick = () => { readForm(); step--; render(); };
      form.onsubmit = e => {
        e.preventDefault();
        readForm();
        if (!draft.name) { $("#wizard-status").textContent = "请填写宠物名字。"; form.elements.name.focus(); return; }
        if (step < 2) { step++; render(); return; }
        if (record(id)) { $("#wizard-status").textContent = "此门牌已安家，请选择其他门牌。"; return; }
        saved.homes[id] = draft;
        persist();
        renderPlots();
        clearPreview();
        openMemorial(id);
        $("#gesture-status").textContent = storageAvailable ? "演示小屋已保存在此浏览器。" : "演示小屋已建好，本次会话结束后会清除。";
      };
      if (step === 1) {
        function renderPreview() {
          const container = $("#media-preview");
          container.replaceChildren();
          if (!previewUrl) return;
          const media = document.createElement(previewKind === "video" ? "video" : "img");
          media.src = previewUrl;
          if (previewKind === "video") media.controls = true;
          else media.alt = "所选照片预览";
          media.onerror = () => { container.textContent = "此浏览器无法预览该文件，可以继续建屋。"; };
          container.append(media);
        }
        $("#media-input").onchange = e => {
          const file = e.currentTarget.files[0];
          if (!file) return;
          clearPreview();
          if (!/^(image|video)\//.test(file.type)) {
            $("#media-preview").textContent = "请选择照片或视频文件。";
            return;
          }
          previewKind = file.type.split("/")[0];
          previewUrl = URL.createObjectURL(file);
          renderPreview();
        };
        renderPreview();
      }
      (form.querySelector("input, textarea") || form.querySelector("button")).focus();
    }
    render();
  }

  const activeScenes = new Map();
  let lightValues;
  const petOptions = Object.fromEntries(["species","coat","material"].map(name=>[name,$("#"+name).value]));
  function getScene(mode) {
    if (activeScenes.has(mode)) return activeScenes.get(mode);
    const created = window.windmillScenes.get(mode);
    if (lightValues) created?.light(lightValues);
    if (mode !== "park" && created) Object.entries(petOptions).forEach(([name,value])=>created.configure(name,value));
    activeScenes.set(mode,created);
    return created;
  }
  function updatePetOption(name,value) {
    petOptions[name] = value;
    getScene("model")?.configure(name,value);
    activeScenes.get("yard")?.configure(name,value);
  }
  const parkScene = getScene("park");
  const world = $("#world");
  const hasHover = matchMedia("(hover: hover)");
  function refreshSceneHint() {
    const parkHint = hasHover.matches ? "悬停探访小屋" : "轻点探访小屋";
    $("#scene-hint").textContent = parkHint+" · 拖动环视";
    $("#model-hint").textContent = hasHover.matches ? "拖动旋转 · Ctrl＋滚轮缩放" : "拖动旋转";
  }
  hasHover.addEventListener("change",refreshSceneHint);
  refreshSceneHint();
  function visitHome(id) {
    if (dialog.open) return;
    if (!parkScene) { openMemorial(id); return; }
    status("正在走向"+record(id).name+"的小屋。");
    parkScene.enter(id,() => {
      scenicMemorial = true;
      status("到了"+record(id).name+"的小屋。");
      openMemorial(id);
    });
  }
  $("#visit-home").onclick = () => visitHome("B-04");
  $("#hotspot").onclick = e => visitHome(e.currentTarget.dataset.home);
  world.addEventListener("visit-home",e=>visitHome(e.detail));

  const light = $("#light"), parkTime = $("#park-time");
  const stages = $$(".stage");
  const localTime = new Intl.DateTimeFormat("zh-CN",{hour:"2-digit",minute:"2-digit",hourCycle:"h23"});
  const phases = [
    {key:"morning",label:"早上",start:5,at:6.6,values:[.61,.09,-.91,.41,.20,.80]},
    {key:"late-morning",label:"上午",start:8,at:9.5,values:[.06,0,-.61,.80,.32,.12]},
    {key:"noon",label:"中午",start:11,at:12,values:[0,0,-.15,.99,.14,0]},
    {key:"afternoon",label:"下午",start:13,at:15.1,values:[.24,0,.62,.70,.29,.04]},
    {key:"dusk",label:"黄昏",start:17,at:17.7,values:[1,.15,.89,.30,.26,.22]},
    {key:"evening",label:"傍晚",start:18.5,at:19.7,values:[.49,.76,.60,.52,.16,.11]},
    {key:"night",label:"深夜",start:22,at:23.5,values:[0,1,.49,.83,-.18,.06]}
  ];
  const morning = phases[0], midnight = phases[phases.length-1];
  const lightCurve = [{...midnight,at:0},{...midnight,at:4.8},...phases,{...midnight,at:24}];
  function currentLight(now) {
    const hour = now.getHours()+now.getMinutes()/60+now.getSeconds()/3600;
    const index = lightCurve.findIndex(phase=>phase.at>hour);
    const start = lightCurve[index-1], end = lightCurve[index];
    const progress = (hour-start.at)/(end.at-start.at);
    const fade = progress*progress*(3-2*progress);
    const phase = phases.findLast(period=>hour>=period.start) || midnight;
    return {values:start.values.map((value,i)=>value+(end.values[i]-value)*fade),label:phase.label+" · "+localTime.format(now),key:phase.key};
  }
  function updateLight() {
    const preview = phases.find(phase=>phase.key===light.value);
    const frame = preview || currentLight(new Date());
    lightValues = frame.values;
    const [dusk,night,sunX,sunY,,mist]=lightValues;
    const properties = {
      "--dusk":dusk.toFixed(4),"--night":night.toFixed(4),"--mist":mist.toFixed(4),
      "--sun-x":(72+sunX*16).toFixed(1)+"%","--sun-y":(54-sunY*38).toFixed(1)+"%"
    };
    stages.forEach(stage=>{ for (const [name,value] of Object.entries(properties)) stage.style.setProperty(name,value); });
    parkTime.hidden = Boolean(preview);
    if (parkTime.textContent !== frame.label) parkTime.textContent = frame.label;
    $("#demo").dataset.period = frame.key;
    activeScenes.forEach(scene=>scene?.light(lightValues));
  }
  light.addEventListener("change",updateLight);
  document.addEventListener("visibilitychange",() => { if (!document.hidden) updateLight(); });
  window.addEventListener("focus",updateLight);
  setInterval(() => { if (!document.hidden && light.value === "live") updateLight(); },5000);
  updateLight();
  ["species","coat","material"].forEach(name => {
    $("#"+name).addEventListener("input",e => updatePetOption(name,e.currentTarget.value));
  });
  $$("[data-act]").forEach(button => button.onclick = () => getScene("yard")?.act(button.dataset.act));
  $("#yard-world").addEventListener("pet-reaction",e=>{ $("#yard-hint").textContent = {
    come:"它朝你跑了过来。",sit:"它坐了下来。",ball:"它跑去追球。",feed:"它低头吃起了零食。",sleep:"它趴下睡着了。",wake:"它醒过来了。",
    head:"它闭上眼睛蹭了蹭。",belly:"它扭了扭身子。",paw:"它抬起了一只爪子。",tail:"它回头摇了摇尾巴。"
  }[e.detail]; });

  const photoDialog = $("#photo-dialog"), thumb = $("#photo-thumb"), workshopImage = $("#workshop-image");
  let workshopUrl;
  function releaseWorkshopPhoto() {
    if (workshopUrl) URL.revokeObjectURL(workshopUrl);
    workshopUrl = undefined;
  }
  $("#workshop-photo").addEventListener("change",e=>{
    const file = e.currentTarget.files[0];
    if (!file) return;
    releaseWorkshopPhoto();
    thumb.hidden = true;
    workshopUrl = URL.createObjectURL(file);
    workshopImage.src = workshopUrl;
  });
  workshopImage.addEventListener("load",()=>{
    thumb.hidden = false;
    $("#photo-status").textContent = "照片已就绪，点击可放大。";
  });
  workshopImage.addEventListener("error",()=>{
    thumb.hidden = true;
    $("#photo-status").textContent = "无法预览这张照片，可以换一张。";
    releaseWorkshopPhoto();
  });
  thumb.onclick = () => {
    $("#photo-full").src = workshopUrl;
    photoDialog.showModal();
  };
  photoDialog.addEventListener("close",()=>thumb.focus({preventScroll:true}));
  window.addEventListener("pagehide",e=>{ if (!e.persisted) releaseWorkshopPhoto(); });

  const lazyScenes = new IntersectionObserver(entries=>{
    for (const entry of entries) {
      if (!entry.isIntersecting) continue;
      getScene(entry.target.id === "workshop-stage" ? "model" : "yard");
      lazyScenes.unobserve(entry.target);
    }
  },{threshold:.17});
  lazyScenes.observe($("#workshop-stage"));
  lazyScenes.observe($("#yard-stage"));

  const story = $("#park-story"), atlas = $("#atlas"), heroCopy = $(".hero-copy"), header = $(".site-header");
  if (!parkScene) story.classList.add("no-3d");
  const motion = matchMedia("(prefers-reduced-motion: reduce)");
  const chapters = [$("#top"),...$$(".chapter")];
  const navLinks = $$(".site-header nav a");
  let scrollFrame = 0, lastProgress = -1, currentChapter;
  function syncScroll() {
    scrollFrame = 0;
    const headerHeight = header.offsetHeight;
    const height = Math.max(1,innerHeight-headerHeight);
    const raw = Math.max(0,Math.min(1,1-(atlas.getBoundingClientRect().top-headerHeight)/(height*.97)));
    const progress = motion.matches ? Number(raw>.59) : raw*raw*(3-2*raw);
    if (progress !== lastProgress) {
      lastProgress = progress;
      story.style.setProperty("--atlas",progress.toFixed(4));
      story.classList.toggle("map-view",progress>.26);
      heroCopy.toggleAttribute("inert",progress>.26 && Boolean(parkScene));
      parkScene?.atlas(progress);
    }
    const active = chapters.findLast(chapter=>chapter.getBoundingClientRect().top<headerHeight+height*.43) || chapters[0];
    if (active !== currentChapter) {
      currentChapter = active;
      navLinks.forEach(link=>{
        if (link.getAttribute("href")==="#"+active.id) link.setAttribute("aria-current","location");
        else link.removeAttribute("aria-current");
      });
    }
    const max = document.documentElement.scrollHeight-innerHeight;
    header.style.setProperty("--reading",Math.max(0,Math.min(1,scrollY/Math.max(1,max))).toFixed(4));
  }
  function queueScroll() { if (!scrollFrame) scrollFrame = requestAnimationFrame(syncScroll); }
  new ResizeObserver(()=>{
    document.documentElement.style.setProperty("--nav-height",header.offsetHeight+"px");
    queueScroll();
  }).observe(header);
  window.addEventListener("scroll",queueScroll,{passive:true});
  window.addEventListener("resize",queueScroll,{passive:true});
  motion.addEventListener("change",queueScroll);
  const reveal = new IntersectionObserver(entries=>{
    entries.forEach(entry=>{
      if (!entry.isIntersecting) return;
      entry.target.classList.add("in-view");
      reveal.unobserve(entry.target);
    });
  },{threshold:.16});
  $$(".chapter").forEach(chapter=>reveal.observe(chapter));
  renderPlots();
  queueScroll();
})();
