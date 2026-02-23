/* ==============================
   Apex MnK Aim Optimizer — App
   ============================== */

// ==================== STATE ====================
let isAnalyzing = false;
let geminiConversation = [];
let capturedBlob = null;
let capturedMimeType = 'video/webm';
let mediaRecorder = null;
let mediaStream = null;
let settingsBeforePattern = null;

const STORAGE_KEYS = {
    API_KEY: 'apex_mnk_apiKey',
    MODEL: 'apex_mnk_model',
    SETTINGS: 'apex_mnk_settings',
    PROFILES: 'apex_mnk_profiles',
    HISTORY: 'apex_mnk_history',
};

const DEFAULT_SETTINGS = {
    dpi: 800,
    sens: 5.0,
    adsMult: 1.0,
    fov: 104,
    mouseAccel: false,
    polling: 1000,
    perOptic: { '1x': 1.0, '2x': 1.0, '3x': 1.0, '4x8x': 1.0, '6x': 1.0, '10x': 1.0 },
};

const GEMINI_API_BASE = 'https://generativelanguage.googleapis.com';

// ==================== INIT ====================
document.addEventListener('DOMContentLoaded', () => {
    loadSettings();
    loadApiConfig();
    loadProfiles();
    loadHistory();
    bindEvents();
    updateCm360();
});

// ==================== SETTINGS ====================
function getSettings() {
    const perOptic = {};
    document.querySelectorAll('.per-optic-slider').forEach(sl => {
        perOptic[sl.dataset.optic] = parseFloat(sl.value);
    });
    return {
        dpi: parseInt(document.getElementById('sliderDPI').value),
        sens: parseFloat(document.getElementById('sliderSens').value),
        adsMult: parseFloat(document.getElementById('sliderADS').value),
        fov: parseInt(document.getElementById('sliderFOV').value),
        mouseAccel: document.getElementById('toggleAccel').checked,
        polling: parseInt(document.getElementById('selectPolling').value),
        perOptic,
    };
}

function applySettings(s) {
    document.getElementById('sliderDPI').value = s.dpi;
    document.getElementById('valDPI').textContent = s.dpi;

    document.getElementById('sliderSens').value = s.sens;
    document.getElementById('valSens').textContent = s.sens;

    document.getElementById('sliderADS').value = s.adsMult;
    document.getElementById('valADS').textContent = s.adsMult;

    document.getElementById('sliderFOV').value = s.fov;
    document.getElementById('valFOV').textContent = s.fov;

    document.getElementById('toggleAccel').checked = s.mouseAccel;
    document.getElementById('valAccel').textContent = s.mouseAccel ? 'ON' : 'OFF';

    document.getElementById('selectPolling').value = s.polling;

    // Per-optic
    if (s.perOptic) {
        document.querySelectorAll('.per-optic-slider').forEach(sl => {
            const key = sl.dataset.optic;
            if (s.perOptic[key] !== undefined) {
                sl.value = s.perOptic[key];
                const valEl = document.querySelector(`.per-optic-val[data-optic="${key}"]`);
                if (valEl) valEl.textContent = s.perOptic[key];
            }
        });
    }

    updateCm360();
    saveSettings();
}

function saveSettings() {
    localStorage.setItem(STORAGE_KEYS.SETTINGS, JSON.stringify(getSettings()));
}

function loadSettings() {
    try {
        const saved = JSON.parse(localStorage.getItem(STORAGE_KEYS.SETTINGS));
        if (saved) applySettings({ ...DEFAULT_SETTINGS, ...saved });
        else applySettings(DEFAULT_SETTINGS);
    } catch {
        applySettings(DEFAULT_SETTINGS);
    }
}

function updateCm360() {
    const s = getSettings();
    const cm = (360 * 2.54) / (s.dpi * s.sens * 0.022);
    document.getElementById('cm360Value').textContent = cm.toFixed(1) + ' cm';

    // eDPI
    const eDPI = Math.round(s.dpi * s.sens);
    const edpiEl = document.getElementById('edpiValue');
    if (edpiEl) edpiEl.textContent = eDPI;

    // Gauge: 0cm = left, 60cm = right
    const maxCm = 60;
    const pct = Math.min(Math.max(cm / maxCm, 0), 1) * 100;
    document.getElementById('gaugeFill').style.width = pct + '%';
    document.getElementById('gaugeCurrent').style.left = `calc(${pct}% - 1.5px)`;

    // Pro average ~24cm
    const proPct = (24 / maxCm) * 100;
    document.getElementById('gaugeProAvg').style.left = `calc(${proPct}% - 1.5px)`;
}

// ==================== API CONFIG ====================
function loadApiConfig() {
    const key = localStorage.getItem(STORAGE_KEYS.API_KEY);
    if (key) document.getElementById('apiKey').value = key;
    const model = localStorage.getItem(STORAGE_KEYS.MODEL);
    if (model) document.getElementById('modelSelect').value = model;
}

function saveApiConfig() {
    localStorage.setItem(STORAGE_KEYS.API_KEY, document.getElementById('apiKey').value.trim());
    localStorage.setItem(STORAGE_KEYS.MODEL, document.getElementById('modelSelect').value);
}

function getApiKey() {
    return document.getElementById('apiKey').value.trim();
}

function getModel() {
    return document.getElementById('modelSelect').value;
}

// ==================== EVENTS ====================
function bindEvents() {
    // Sliders
    ['sliderDPI', 'sliderSens', 'sliderADS', 'sliderFOV'].forEach(id => {
        const el = document.getElementById(id);
        const valId = 'val' + id.replace('slider', '');
        el.addEventListener('input', () => {
            document.getElementById(valId).textContent = el.value;
            updateCm360();
            saveSettings();
        });
    });

    // Toggle
    document.getElementById('toggleAccel').addEventListener('change', (e) => {
        document.getElementById('valAccel').textContent = e.target.checked ? 'ON' : 'OFF';
        saveSettings();
    });

    // Polling
    document.getElementById('selectPolling').addEventListener('change', saveSettings);

    // Per-optic sliders
    document.querySelectorAll('.per-optic-slider').forEach(sl => {
        sl.addEventListener('input', () => {
            const valEl = document.querySelector(`.per-optic-val[data-optic="${sl.dataset.optic}"]`);
            if (valEl) valEl.textContent = sl.value;
            saveSettings();
        });
    });

    // Per-optic toggle
    document.getElementById('btnTogglePerOptic').addEventListener('click', () => {
        const grid = document.getElementById('perOpticGrid');
        const btn = document.getElementById('btnTogglePerOptic');
        const isHidden = grid.style.display === 'none';
        grid.style.display = isHidden ? 'grid' : 'none';
        btn.classList.toggle('open', isHidden);
    });

    // API
    document.getElementById('apiKey').addEventListener('change', saveApiConfig);
    document.getElementById('modelSelect').addEventListener('change', saveApiConfig);

    // Toggle API key visibility
    document.getElementById('toggleApiKey').addEventListener('click', () => {
        const input = document.getElementById('apiKey');
        input.type = input.type === 'password' ? 'text' : 'password';
    });

    // Video
    document.getElementById('btnScreenCapture').addEventListener('click', startScreenCapture);
    document.getElementById('btnUploadVideo').addEventListener('click', () => document.getElementById('videoFileInput').click());
    document.getElementById('videoFileInput').addEventListener('change', handleVideoFile);
    document.getElementById('btnAnalyze').addEventListener('click', startAnalysis);

    // Chat
    document.getElementById('btnChatSend').addEventListener('click', sendChatMessage);
    document.getElementById('chatInput').addEventListener('keydown', (e) => {
        if (e.key === 'Enter' && !e.isComposing) sendChatMessage();
    });

    // Profiles
    document.getElementById('btnSaveProfile').addEventListener('click', saveProfile);
    document.getElementById('btnLoadProfile').addEventListener('click', loadProfile);
    document.getElementById('btnDeleteProfile').addEventListener('click', deleteProfile);
    document.getElementById('btnExportProfile').addEventListener('click', exportProfile);
    document.getElementById('btnImportProfile').addEventListener('click', () => document.getElementById('importFileInput').click());
    document.getElementById('importFileInput').addEventListener('change', importProfile);

    // Help modal
    document.getElementById('btnHelp').addEventListener('click', () => {
        document.getElementById('helpModal').style.display = 'flex';
    });
    document.getElementById('btnCloseHelp').addEventListener('click', () => {
        document.getElementById('helpModal').style.display = 'none';
    });
    document.getElementById('helpModal').addEventListener('click', (e) => {
        if (e.target === e.currentTarget) {
            document.getElementById('helpModal').style.display = 'none';
        }
    });

    // Practice routine
    document.getElementById('btnGenPractice').addEventListener('click', generatePracticeRoutine);
}

// ==================== SECTION COLLAPSE ====================
function toggleSection(id) {
    document.getElementById(id).classList.toggle('collapsed');
}

// ==================== SCREEN CAPTURE ====================
async function startScreenCapture() {
    try {
        if (mediaStream) {
            mediaStream.getTracks().forEach(t => t.stop());
            mediaStream = null;
        }
        mediaStream = await navigator.mediaDevices.getDisplayMedia({
            video: { width: { ideal: 1920 }, height: { ideal: 1080 }, frameRate: { ideal: 30 } },
            audio: false,
        });

        const videoEl = document.getElementById('videoPreview');
        videoEl.srcObject = mediaStream;
        videoEl.muted = true;
        videoEl.play();

        document.getElementById('videoPreviewArea').style.display = 'block';
        document.getElementById('videoInfo').textContent = '画面共有中 — 「15秒録画 & Gemini分析」を押すと録画→分析を開始します';
        document.getElementById('btnAnalyze').disabled = false;
        document.getElementById('btnAnalyze').innerHTML = '<span class="btn-icon-left">🚀</span> 15秒録画 & Gemini分析';

        // Detect when user stops sharing
        mediaStream.getVideoTracks()[0].addEventListener('ended', () => {
            document.getElementById('videoPreviewArea').style.display = 'none';
            if (!capturedBlob) document.getElementById('btnAnalyze').disabled = true;
            mediaStream = null;
        });
    } catch (err) {
        console.error('Screen capture error:', err);
        showStatusError('画面共有がキャンセルまたは失敗しました: ' + err.message);
    }
}

// ==================== VIDEO FILE ====================
function handleVideoFile(e) {
    const file = e.target.files[0];
    if (!file) return;

    capturedBlob = file;
    capturedMimeType = file.type || 'video/mp4';

    const videoEl = document.getElementById('videoPreview');
    videoEl.srcObject = null;
    videoEl.src = URL.createObjectURL(file);
    videoEl.play();

    document.getElementById('videoPreviewArea').style.display = 'block';
    const sizeMB = (file.size / (1024 * 1024)).toFixed(1);
    document.getElementById('videoInfo').textContent = `${file.name} (${sizeMB} MB)`;
    document.getElementById('btnAnalyze').disabled = false;
    document.getElementById('btnAnalyze').innerHTML = '<span class="btn-icon-left">🚀</span> 動画をGemini分析';

    // Stop screen capture if active
    if (mediaStream) {
        mediaStream.getTracks().forEach(t => t.stop());
        mediaStream = null;
    }
}

// ==================== ANALYSIS ====================
async function startAnalysis() {
    if (isAnalyzing) return;

    const apiKey = getApiKey();
    if (!apiKey) {
        alert('Gemini APIキーを入力してください。\nGoogle AI Studio (https://aistudio.google.com/apikey) で無料取得できます。');
        return;
    }

    isAnalyzing = true;
    document.getElementById('btnAnalyze').disabled = true;
    showStatus();

    try {
        // Step 1: Record or use uploaded file
        setStep('init');
        let blob, mimeType;

        if (mediaStream && mediaStream.active) {
            // Record 15 seconds
            setStatusMessage('15秒間録画中...');
            const result = await recordStream(mediaStream, 15000);
            blob = result.blob;
            mimeType = result.mimeType;
        } else if (capturedBlob) {
            blob = capturedBlob;
            mimeType = capturedMimeType;
        } else {
            throw new Error('動画ソースがありません。画面共有または動画ファイルを選択してください。');
        }

        const sizeMB = (blob.size / (1024 * 1024)).toFixed(1);
        setStatusMessage(`動画準備完了 (${sizeMB} MB)`);

        // Step 2: Upload to Gemini
        setStep('upload');
        setStatusMessage('Gemini File APIにアップロード中...');
        const fileData = await uploadToGemini(blob, mimeType, apiKey);
        setStatusMessage('アップロード完了');

        // Step 3: Wait for processing
        setStep('process');
        setStatusMessage('Geminiがファイルを処理中...');
        const processedFile = await waitForProcessing(fileData.name, apiKey);

        // Step 4: Analyze
        setStep('analyze');
        setStatusMessage('AIが動画を分析中...');
        const analysisResult = await analyzeVideo(processedFile, apiKey);

        // Step 5: Cleanup uploaded file
        try {
            await deleteGeminiFile(fileData.name, apiKey);
        } catch (e) {
            console.warn('File cleanup failed:', e);
        }

        // Display result
        displayResult(analysisResult);
        saveToHistory(analysisResult);

        setStep('done');
        setStatusMessage('分析完了！');

    } catch (err) {
        console.error('Analysis error:', err);
        showStatusError(err.message);
    } finally {
        isAnalyzing = false;
        document.getElementById('btnAnalyze').disabled = false;
    }
}

// ==================== RECORDER ====================
function recordStream(stream, durationMs) {
    return new Promise((resolve, reject) => {
        const chunks = [];
        const mimeType = MediaRecorder.isTypeSupported('video/webm;codecs=vp9')
            ? 'video/webm;codecs=vp9'
            : MediaRecorder.isTypeSupported('video/webm')
                ? 'video/webm'
                : 'video/mp4';

        mediaRecorder = new MediaRecorder(stream, { mimeType });

        mediaRecorder.ondataavailable = (e) => {
            if (e.data.size > 0) chunks.push(e.data);
        };

        mediaRecorder.onstop = () => {
            const blob = new Blob(chunks, { type: mimeType });
            resolve({ blob, mimeType: mimeType.split(';')[0] });
        };

        mediaRecorder.onerror = (e) => reject(new Error('録画エラー: ' + e.error));

        mediaRecorder.start(1000); // 1s timeslice

        // Countdown display
        let remaining = Math.ceil(durationMs / 1000);
        const countdownInterval = setInterval(() => {
            remaining--;
            if (remaining > 0) {
                setStatusMessage(`録画中... 残り ${remaining} 秒`);
            }
        }, 1000);

        setTimeout(() => {
            clearInterval(countdownInterval);
            if (mediaRecorder.state === 'recording') {
                mediaRecorder.stop();
            }
        }, durationMs);
    });
}

// ==================== GEMINI FILE API ====================
async function uploadToGemini(blob, mimeType, apiKey) {
    const uploadUrl = `${GEMINI_API_BASE}/upload/v1beta/files?key=${apiKey}`;
    const fileName = `apex_analysis_${Date.now()}`;

    // 1. Initialize resumable upload
    const initRes = await fetch(uploadUrl, {
        method: 'POST',
        headers: {
            'X-Goog-Upload-Protocol': 'resumable',
            'X-Goog-Upload-Command': 'start',
            'X-Goog-Upload-Header-Content-Length': blob.size.toString(),
            'X-Goog-Upload-Header-Content-Type': mimeType,
            'Content-Type': 'application/json',
        },
        body: JSON.stringify({ file: { displayName: fileName } }),
    });

    if (!initRes.ok) {
        const errText = await initRes.text();
        throw new Error(`アップロード初期化失敗 (${initRes.status}): ${errText}`);
    }

    const resumeUrl = initRes.headers.get('X-Goog-Upload-URL');
    if (!resumeUrl) throw new Error('アップロードURLが取得できませんでした');

    // 2. Upload data
    setStatusMessage('動画データをアップロード中...');
    const uploadRes = await fetch(resumeUrl, {
        method: 'PUT',
        headers: {
            'Content-Length': blob.size.toString(),
            'X-Goog-Upload-Offset': '0',
            'X-Goog-Upload-Command': 'upload, finalize',
        },
        body: blob,
    });

    if (!uploadRes.ok) {
        const errText = await uploadRes.text();
        throw new Error(`アップロード失敗 (${uploadRes.status}): ${errText}`);
    }

    const uploadData = await uploadRes.json();
    return uploadData.file;
}

async function waitForProcessing(fileName, apiKey) {
    const maxWait = 120; // 120 seconds max
    let waited = 0;

    while (waited < maxWait) {
        const res = await fetch(`${GEMINI_API_BASE}/v1beta/${fileName}?key=${apiKey}`);
        if (!res.ok) throw new Error('ファイル状態の取得に失敗しました');

        const fileInfo = await res.json();
        const state = fileInfo.state;

        if (state === 'ACTIVE') return fileInfo;
        if (state === 'FAILED') throw new Error('Geminiでのファイル処理に失敗しました');

        setStatusMessage(`ファイル処理中... (${waited}秒経過)`);
        await new Promise(r => setTimeout(r, 2000));
        waited += 2;
    }

    throw new Error('ファイル処理がタイムアウトしました (120秒)');
}

async function analyzeVideo(fileInfo, apiKey) {
    const model = getModel();
    const settings = getSettings();
    const prompt = buildAnalysisPrompt(settings);

    const url = `${GEMINI_API_BASE}/v1beta/models/${model}:generateContent?key=${apiKey}`;

    const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
            contents: [{
                parts: [
                    { text: prompt },
                    {
                        fileData: {
                            mimeType: fileInfo.mimeType,
                            fileUri: fileInfo.uri,
                        }
                    }
                ]
            }]
        })
    });

    if (!res.ok) {
        const errText = await res.text();
        throw new Error(`分析リクエスト失敗 (${res.status}): ${errText}`);
    }

    const data = await res.json();
    const text = data.candidates?.[0]?.content?.parts?.[0]?.text;
    if (!text) throw new Error('分析結果が空でした。動画の内容を確認してください。');

    // Init conversation for chat
    geminiConversation = [
        { role: 'user', parts: [{ text: prompt }] },
        { role: 'model', parts: [{ text }] },
    ];

    return { text, model, timestamp: new Date().toISOString() };
}

async function deleteGeminiFile(fileName, apiKey) {
    await fetch(`${GEMINI_API_BASE}/v1beta/${fileName}?key=${apiKey}`, { method: 'DELETE' });
}

// ==================== PROMPT ====================
function buildAnalysisPrompt(s) {
    const cmPer360 = (360 * 2.54) / (s.dpi * s.sens * 0.022);
    const perOpticText = s.perOptic
        ? Object.entries(s.perOptic).map(([k, v]) => `  - ${k}: ${v}`).join('\n')
        : '  (デフォルト: 全て1.0)';

    return `あなたはAPEX Legendsの**キーマウエイム最適化コーチ**です。
提供するプレイ動画から、マウスエイムの質を分析してください。

【最重要ルール: データ駆動の分析のみ】
- 動画の観察結果のみに基づいて提案すること
- 各提案にデータ根拠を添えること

【動画観察ポイント】
マウス(エイム)の観察:
- クロスヘア配置（ヘッドライン維持、プリエイム）
- 追いエイムの精度（トラッキング）
- フリックエイムの精度とオーバーシュート
- リコイル制御の質
- ADS時 vs 腰撃ち時のエイム精度

キーボード(移動)の観察:
⚠️ キャラクターの移動を注意深く観察すること。「立ち位置を固定している」と安易に判断しないこと。
- レレレ撃ち(ADAD)の頻度と切り替え速度
- 移動しながらのエイム精度
- ポジショニング（遮蔽物の活用、間合い管理）
- バニーホップ、壁ジャンプ等のムーブメントテクニック

【現在の設定値】
- マウスDPI: ${s.dpi}
- ゲーム内感度: ${s.sens} (Apex内設定値、範囲0.2〜20.0)
- ADS感度倍率（共通）: ${s.adsMult}
- スコープ別ADS倍率:
${perOpticText}
- FOV: ${s.fov}
- マウス加速: OFF（※競技プレイでは必ずOFF推奨）
- ポーリングレート: ${s.polling} Hz
- cm/360°: ${cmPer360.toFixed(1)} cm

【重要な制約】
- マウス加速は全パターンで必ずOFF（false）にすること。競技FPSではマウス加速OFFが必須です。

【出力形式】
▶【動画から観察されたエイムの事実】タイムスタンプ引用
▶【エイム改善アクション】5つ以上、根拠付き
▶【設定提案 — 3パターン】
  各パラメータ:
  - マウスDPI: 現在${s.dpi} → 3パターン
  - ゲーム内感度: 現在${s.sens} → 3パターン (範囲0.2〜20.0)
  - ADS感度倍率: 現在${s.adsMult} → 3パターン
  - FOV: 現在${s.fov} → 3パターン
  - マウス加速: 全パターンOFF固定
  - ポーリングレート: 推奨値
▶【推奨パターン】データ根拠付きで1つ選択
▶【エイムスコア】100点満点
▶【設定JSON】以下の形式で必ず出力:
\`\`\`json
{"patterns":{"A":{"label":"安定重視","dpi":${s.dpi},"sens":${s.sens},"adsMult":${s.adsMult},"fov":${s.fov},"mouseAccel":false,"polling":${s.polling}},"B":{"label":"バランス","dpi":${s.dpi},"sens":${s.sens},"adsMult":${s.adsMult},"fov":${s.fov},"mouseAccel":false,"polling":${s.polling}},"C":{"label":"攻撃重視","dpi":${s.dpi},"sens":${s.sens},"adsMult":${s.adsMult},"fov":${s.fov},"mouseAccel":false,"polling":${s.polling}}},"recommended":"A"}
\`\`\``;
}

// ==================== PATTERN JSON EXTRACTION ====================
function extractPatternJSON(responseText) {
    let jsonStr = null;

    // Method 1: Code fence
    const fence = responseText.match(/```json\s*\r?\n?([\s\S]*?)\r?\n?\s*```/);
    if (fence) {
        jsonStr = fence[1].trim();
    }

    // Method 2: Bracket count
    if (!jsonStr) {
        let startIdx = responseText.indexOf('{"patterns"');
        if (startIdx === -1) {
            const alt = responseText.indexOf('"patterns"');
            if (alt > 0) {
                for (let j = alt - 1; j >= 0; j--) {
                    if (responseText[j] === '{') { startIdx = j; break; }
                    if (!' \n\r\t'.includes(responseText[j])) break;
                }
            }
        }
        if (startIdx !== -1) {
            let depth = 0, end = -1;
            for (let i = startIdx; i < responseText.length; i++) {
                if (responseText[i] === '{') depth++;
                else if (responseText[i] === '}') {
                    depth--;
                    if (depth === 0) { end = i + 1; break; }
                }
            }
            if (end > startIdx) jsonStr = responseText.substring(startIdx, end);
        }
    }

    if (!jsonStr) return null;

    try {
        const parsed = JSON.parse(jsonStr);
        if (parsed && parsed.patterns) return parsed;
    } catch (e) {
        console.warn('Pattern JSON parse error:', e, jsonStr);
    }
    return null;
}

// ==================== DISPLAY RESULT ====================
function displayResult(result) {
    document.getElementById('resultCard').style.display = 'block';
    document.getElementById('chatCard').style.display = 'block';
    document.getElementById('practiceCard').style.display = 'block';

    // Format text
    const content = document.getElementById('resultContent');
    content.textContent = result.text;

    // Extract patterns
    const patterns = extractPatternJSON(result.text);
    renderPatternButtons(patterns);

    // Save pre-pattern settings for restore
    settingsBeforePattern = getSettings();

    // Scroll to result
    document.getElementById('resultCard').scrollIntoView({ behavior: 'smooth', block: 'start' });
}

function renderPatternButtons(patternData) {
    const container = document.getElementById('patternButtons');
    container.innerHTML = '';

    if (!patternData || !patternData.patterns) return;

    const patterns = patternData.patterns;
    const recommended = patternData.recommended;

    ['A', 'B', 'C'].forEach(key => {
        if (!patterns[key]) return;
        const p = patterns[key];
        const btn = document.createElement('button');
        btn.className = `btn-pattern pattern-${key.toLowerCase()}`;
        if (recommended && recommended.toUpperCase() === key) {
            btn.classList.add('recommended');
        }
        btn.textContent = `${key}: ${p.label || key}`;
        btn.title = `DPI:${p.dpi} / 感度:${p.sens} / ADS:${p.adsMult} / FOV:${p.fov}`;
        btn.addEventListener('click', () => {
            applySettings({
                dpi: p.dpi || DEFAULT_SETTINGS.dpi,
                sens: p.sens || DEFAULT_SETTINGS.sens,
                adsMult: p.adsMult || DEFAULT_SETTINGS.adsMult,
                fov: p.fov || DEFAULT_SETTINGS.fov,
                mouseAccel: p.mouseAccel !== undefined ? p.mouseAccel : DEFAULT_SETTINGS.mouseAccel,
                polling: p.polling || DEFAULT_SETTINGS.polling,
            });
        });
        container.appendChild(btn);
    });

    // Restore button
    const restoreBtn = document.createElement('button');
    restoreBtn.className = 'btn-pattern pattern-restore';
    restoreBtn.textContent = '↩ 元に戻す';
    restoreBtn.addEventListener('click', () => {
        if (settingsBeforePattern) applySettings(settingsBeforePattern);
    });
    container.appendChild(restoreBtn);
}

// ==================== STATUS ====================
function showStatus() {
    document.getElementById('statusBar').style.display = 'block';
    ['init', 'upload', 'process', 'analyze'].forEach(s => {
        const el = document.getElementById('step-' + s);
        el.className = 'step';
    });
    document.getElementById('progressFill').style.width = '0%';
    document.getElementById('statusMessage').textContent = '';
}

function setStep(step) {
    const steps = ['init', 'upload', 'process', 'analyze'];
    const idx = steps.indexOf(step);
    const progressMap = { init: 10, upload: 35, process: 60, analyze: 85, done: 100 };

    steps.forEach((s, i) => {
        const el = document.getElementById('step-' + s);
        if (i < idx) el.className = 'step done';
        else if (i === idx) el.className = 'step active';
        else el.className = 'step';
    });

    if (step === 'done') {
        steps.forEach(s => document.getElementById('step-' + s).className = 'step done');
    }

    document.getElementById('progressFill').style.width = (progressMap[step] || 0) + '%';
}

function setStatusMessage(msg) {
    document.getElementById('statusMessage').textContent = msg;
}

function showStatusError(msg) {
    document.getElementById('statusBar').style.display = 'block';
    setStatusMessage('❌ エラー: ' + msg);
    ['init', 'upload', 'process', 'analyze'].forEach(s => {
        const el = document.getElementById('step-' + s);
        if (el.classList.contains('active')) el.className = 'step error';
    });
}

// ==================== CHAT ====================
async function sendChatMessage() {
    const input = document.getElementById('chatInput');
    const message = input.value.trim();
    if (!message) return;

    const apiKey = getApiKey();
    if (!apiKey) {
        alert('APIキーを入力してください');
        return;
    }

    if (geminiConversation.length === 0) {
        alert('まず動画分析を行ってください');
        return;
    }

    input.value = '';
    appendChatMessage('user', message);

    // Build note with context
    const note = `※前回の分析結果を踏まえて回答してください。設定変更を提案する場合は以下の形式でJSON設定ブロックも出力してください:
\`\`\`json
{"patterns":{"A":{"label":"...","dpi":n,"sens":n,"adsMult":n,"fov":n,"mouseAccel":false,"polling":n},...},"recommended":"A"}
\`\`\`

ユーザー: ${message}`;

    geminiConversation.push({ role: 'user', parts: [{ text: note }] });

    const model = getModel();
    const url = `${GEMINI_API_BASE}/v1beta/models/${model}:generateContent?key=${apiKey}`;

    try {
        const res = await fetch(url, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ contents: geminiConversation }),
        });

        if (!res.ok) {
            const errText = await res.text();
            throw new Error(`チャットエラー (${res.status}): ${errText}`);
        }

        const data = await res.json();
        const reply = data.candidates?.[0]?.content?.parts?.[0]?.text || '(応答なし)';

        geminiConversation.push({ role: 'model', parts: [{ text: reply }] });
        appendChatMessage('model', reply);

        // Check for pattern updates
        const patterns = extractPatternJSON(reply);
        if (patterns) renderPatternButtons(patterns);
    } catch (err) {
        appendChatMessage('model', '❌ エラー: ' + err.message);
    }
}

function appendChatMessage(role, text) {
    const container = document.getElementById('chatMessages');
    const div = document.createElement('div');
    div.className = `chat-msg ${role}`;
    div.textContent = text;
    container.appendChild(div);
    container.scrollTop = container.scrollHeight;
}

// ==================== PRACTICE ROUTINE ====================
async function generatePracticeRoutine() {
    const apiKey = getApiKey();
    if (!apiKey) { alert('APIキーを入力してください'); return; }
    if (geminiConversation.length === 0) { alert('まず動画分析を行ってください'); return; }

    const target = document.getElementById('practiceTarget').value;
    const targetLabels = {
        total: '総合的なエイム改善',
        tracking: 'トラッキング（追いエイム）強化',
        flick: 'フリックエイム強化',
        recoil: 'リコイル制御の改善',
        movement: 'ムーブメント中のエイム精度向上',
    };

    const btn = document.getElementById('btnGenPractice');
    btn.disabled = true;
    btn.innerHTML = '<span class="btn-icon-left">⏳</span> 生成中...';

    const prompt = `先ほどのエイム分析結果を踏まえて、このプレイヤー専用の**エイム練習メニュー**を作成してください。

【練習の重点】${targetLabels[target]}

【出力形式】
以下の3つのカテゴリで練習メニューを提案：

🎯 **Kovaak's / Aim Lab 推奨シナリオ（5つ以上）**
各シナリオについて：
- シナリオ名（実在するもの）
- なぜこのプレイヤーに必要か（分析結果と紐づけ）
- 練習時間の目安
- 意識するポイント

🔫 **Apex射撃訓練場での練習メニュー（3つ以上）**
- 具体的な練習方法
- 使用する武器
- 練習時間の目安
- 達成目標

📋 **1日の練習ルーティン（30分版 / 60分版）**
- 時間配分
- ウォームアップ→メイン練習→クールダウンの構成

※分析で見つかった弱点を重点的にカバーする内容にすること`;

    geminiConversation.push({ role: 'user', parts: [{ text: prompt }] });

    const model = getModel();
    const url = `${GEMINI_API_BASE}/v1beta/models/${model}:generateContent?key=${apiKey}`;

    try {
        const res = await fetch(url, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ contents: geminiConversation }),
        });

        if (!res.ok) {
            const errText = await res.text();
            throw new Error(`練習メニュー生成エラー (${res.status}): ${errText}`);
        }

        const data = await res.json();
        const reply = data.candidates?.[0]?.content?.parts?.[0]?.text || '(生成できませんでした)';

        geminiConversation.push({ role: 'model', parts: [{ text: reply }] });

        const contentEl = document.getElementById('practiceContent');
        contentEl.textContent = reply;
        contentEl.style.display = 'block';
        contentEl.scrollIntoView({ behavior: 'smooth' });
    } catch (err) {
        const contentEl = document.getElementById('practiceContent');
        contentEl.textContent = '❌ エラー: ' + err.message;
        contentEl.style.display = 'block';
    } finally {
        btn.disabled = false;
        btn.innerHTML = '<span class="btn-icon-left">🏋️</span> 練習メニューを生成';
    }
}

// ==================== PROFILES ====================
function getProfiles() {
    try {
        return JSON.parse(localStorage.getItem(STORAGE_KEYS.PROFILES)) || {};
    } catch { return {}; }
}

function saveProfiles(profiles) {
    localStorage.setItem(STORAGE_KEYS.PROFILES, JSON.stringify(profiles));
    loadProfiles();
}

function loadProfiles() {
    const profiles = getProfiles();
    const select = document.getElementById('profileSelect');
    select.innerHTML = '<option value="">— プロファイルを選択 —</option>';
    Object.keys(profiles).forEach(name => {
        const opt = document.createElement('option');
        opt.value = name;
        opt.textContent = name;
        select.appendChild(opt);
    });
}

function saveProfile() {
    const nameInput = document.getElementById('profileName');
    const name = nameInput.value.trim();
    if (!name) {
        alert('プロファイル名を入力してください');
        return;
    }

    const profiles = getProfiles();
    profiles[name] = getSettings();
    saveProfiles(profiles);
    nameInput.value = '';

    // Select the saved profile
    document.getElementById('profileSelect').value = name;
}

function loadProfile() {
    const name = document.getElementById('profileSelect').value;
    if (!name) {
        alert('プロファイルを選択してください');
        return;
    }

    const profiles = getProfiles();
    if (profiles[name]) {
        applySettings({ ...DEFAULT_SETTINGS, ...profiles[name] });
    }
}

function deleteProfile() {
    const name = document.getElementById('profileSelect').value;
    if (!name) {
        alert('削除するプロファイルを選択してください');
        return;
    }

    if (!confirm(`「${name}」を削除しますか？`)) return;

    const profiles = getProfiles();
    delete profiles[name];
    saveProfiles(profiles);
}

function exportProfile() {
    const settings = getSettings();
    const name = document.getElementById('profileName').value.trim() || 'apex_mnk_settings';
    const blob = new Blob([JSON.stringify(settings, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${name}.json`;
    a.click();
    URL.revokeObjectURL(url);
}

function importProfile(e) {
    const file = e.target.files[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (ev) => {
        try {
            const data = JSON.parse(ev.target.result);
            applySettings({ ...DEFAULT_SETTINGS, ...data });
            alert('プロファイルをインポートしました');
        } catch (err) {
            alert('JSONファイルの読み込みに失敗しました: ' + err.message);
        }
    };
    reader.readAsText(file);
    e.target.value = '';
}

// ==================== HISTORY ====================
function getHistory() {
    try {
        return JSON.parse(localStorage.getItem(STORAGE_KEYS.HISTORY)) || [];
    } catch { return []; }
}

function saveToHistory(result) {
    const history = getHistory();

    // Extract score from result
    let score = null;
    const scoreMatch = result.text.match(/エイムスコア[】\]：:]\s*(\d+)/);
    if (scoreMatch) score = parseInt(scoreMatch[1]);

    history.unshift({
        timestamp: result.timestamp,
        model: result.model,
        score: score,
        text: result.text,
    });

    // Keep max 10
    if (history.length > 10) history.length = 10;

    localStorage.setItem(STORAGE_KEYS.HISTORY, JSON.stringify(history));
    loadHistory();
}

function loadHistory() {
    const history = getHistory();
    const container = document.getElementById('historyList');

    if (history.length === 0) {
        container.innerHTML = '<p class="empty-state">まだ分析履歴がありません。</p>';
        return;
    }

    container.innerHTML = '';
    history.forEach((item, idx) => {
        const div = document.createElement('div');
        div.className = 'history-item';

        const date = new Date(item.timestamp);
        const dateStr = date.toLocaleDateString('ja-JP') + ' ' + date.toLocaleTimeString('ja-JP', { hour: '2-digit', minute: '2-digit' });

        div.innerHTML = `
            <div class="history-item-left">
                <span class="history-date">${dateStr}</span>
                <span class="history-model">${item.model || 'unknown'}</span>
            </div>
            <div class="history-actions">
                <button class="btn btn-secondary" onclick="viewHistory(${idx})" style="padding:6px 12px;font-size:12px;">詳細</button>
                <button class="btn btn-danger" onclick="deleteHistory(${idx})" style="padding:6px 12px;font-size:12px;">🗑️</button>
            </div>
            ${item.score !== null ? `<div class="history-score">${item.score}</div>` : ''}
        `;

        container.appendChild(div);
    });
}

function viewHistory(idx) {
    const history = getHistory();
    if (!history[idx]) return;

    const item = history[idx];
    document.getElementById('resultCard').style.display = 'block';
    document.getElementById('resultContent').textContent = item.text;

    const patterns = extractPatternJSON(item.text);
    renderPatternButtons(patterns);
    settingsBeforePattern = getSettings();

    document.getElementById('resultCard').scrollIntoView({ behavior: 'smooth' });
}

function deleteHistory(idx) {
    if (!confirm('この分析履歴を削除しますか？')) return;
    const history = getHistory();
    history.splice(idx, 1);
    localStorage.setItem(STORAGE_KEYS.HISTORY, JSON.stringify(history));
    loadHistory();
}
