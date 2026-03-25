/**
 * Competitor Monitor - Frontend Application
 * Мониторинг конкурентов - MVP ассистент
 */

// === State ===
const state = {
    currentTab: 'text',
    selectedImage: null,
    isLoading: false,
    historyItems: []
};

// === DOM Elements ===
const elements = {
    // Navigation
    navButtons: document.querySelectorAll('.nav-btn'),
    tabContents: document.querySelectorAll('.tab-content'),
    
    // Text analysis
    competitorText: document.getElementById('competitor-text'),
    analyzeTextBtn: document.getElementById('analyze-text-btn'),
    
    // Image analysis
    uploadZone: document.getElementById('upload-zone'),
    imageInput: document.getElementById('image-input'),
    previewContainer: document.getElementById('preview-container'),
    imagePreview: document.getElementById('image-preview'),
    removeImageBtn: document.getElementById('remove-image'),
    analyzeImageBtn: document.getElementById('analyze-image-btn'),
    
    // Parse demo
    urlInput: document.getElementById('url-input'),
    parseBtn: document.getElementById('parse-btn'),
    parseAllBtn: document.getElementById('parse-all-btn'),
    
    // History
    historyList: document.getElementById('history-list'),
    clearHistoryBtn: document.getElementById('clear-history-btn'),
    historyDetailSection: document.getElementById('history-detail-section'),
    historyDetailContent: document.getElementById('history-detail-content'),
    closeHistoryDetailBtn: document.getElementById('close-history-detail'),
    
    // Results
    resultsSection: document.getElementById('results-section'),
    resultsContent: document.getElementById('results-content'),
    closeResultsBtn: document.getElementById('close-results'),
    
    // Loading
    loadingOverlay: document.getElementById('loading-overlay')
};

// === API Functions ===
const api = {
    baseUrl: '',
    
    async analyzeText(text) {
        const response = await fetch(`${this.baseUrl}/analyze_text`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ text })
        });
        return response.json();
    },
    
    async analyzeImage(file) {
        const formData = new FormData();
        formData.append('file', file);
        
        const response = await fetch(`${this.baseUrl}/analyze_image`, {
            method: 'POST',
            body: formData
        });
        return response.json();
    },
    
    async parseDemo(url) {
        const response = await fetch(`${this.baseUrl}/parse_demo`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ url })
        });
        return response.json();
    },

    async parseDemoBatch() {
        const response = await fetch(`${this.baseUrl}/parse_batch`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({})
        });
        let data = {};
        try {
            data = await response.json();
        } catch {
            data = {};
        }
        if (!response.ok) {
            const d = data.detail;
            const msg =
                typeof d === 'string'
                    ? d
                    : Array.isArray(d)
                      ? d.map((e) => e.msg || JSON.stringify(e)).join('; ')
                      : data.message || `Ошибка сервера (${response.status})`;
            throw new Error(msg);
        }
        return data;
    },
    
    async getHistory() {
        const response = await fetch(`${this.baseUrl}/history`);
        return response.json();
    },
    
    async clearHistory() {
        const response = await fetch(`${this.baseUrl}/history`, {
            method: 'DELETE'
        });
        return response.json();
    }
};

function escapeHtml(text) {
    if (text == null) return '';
    const s = String(text);
    return s
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;');
}

/** Ответ из API иногда приходит строкой JSON */
function parseFullResponse(raw) {
    if (raw == null) return null;
    if (typeof raw === 'string') {
        try {
            return JSON.parse(raw);
        } catch {
            return null;
        }
    }
    if (typeof raw === 'object') return raw;
    return null;
}

// === UI Functions ===
const ui = {
    showLoading() {
        state.isLoading = true;
        elements.loadingOverlay.style.display = 'flex';
    },
    
    hideLoading() {
        state.isLoading = false;
        elements.loadingOverlay.style.display = 'none';
    },
    
    showTab(tabId) {
        state.currentTab = tabId;
        
        // Update navigation
        elements.navButtons.forEach(btn => {
            btn.classList.toggle('active', btn.dataset.tab === tabId);
        });
        
        // Update content
        elements.tabContents.forEach(content => {
            content.classList.toggle('active', content.id === `${tabId}-tab`);
        });
        
        // Load history if needed
        if (tabId === 'history') {
            this.loadHistory();
        } else {
            this.hideHistoryDetail();
        }
    },
    
    showResults(html) {
        elements.resultsContent.innerHTML = html;
        elements.resultsSection.hidden = false;
        elements.resultsSection.scrollIntoView({ behavior: 'smooth' });
    },
    
    hideResults() {
        elements.resultsSection.hidden = true;
    },

    showHistoryDetail(html) {
        elements.historyDetailContent.innerHTML = html;
        elements.historyDetailSection.hidden = false;
        elements.resultsSection.hidden = true;
        elements.historyDetailSection.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    },

    hideHistoryDetail() {
        if (elements.historyDetailSection) {
            elements.historyDetailSection.hidden = true;
        }
        if (elements.historyDetailContent) {
            elements.historyDetailContent.innerHTML = '';
        }
    },
    
    showError(message) {
        const html = `
            <div class="error-message">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                    <circle cx="12" cy="12" r="10"/>
                    <line x1="12" y1="8" x2="12" y2="12"/>
                    <line x1="12" y1="16" x2="12.01" y2="16"/>
                </svg>
                <span>${message}</span>
            </div>
        `;
        this.showResults(html);
    },
    
    renderScoreWithDescriptionBlock(scored, heading, iconSvgInner) {
        if (scored == null || scored.score === undefined || scored.score === null) {
            return '';
        }
        const score = Math.max(0, Math.min(10, Number(scored.score)));
        if (Number.isNaN(score)) {
            return '';
        }
        const scorePercent = (score / 10) * 100;
        const desc = (scored.description && String(scored.description).trim()) || '';
        return `
            <div class="result-block">
                <h3>
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                        ${iconSvgInner}
                    </svg>
                    ${heading}
                </h3>
                <div class="score-display">
                    <span class="score-value">${score}/10</span>
                    <div class="score-bar">
                        <div class="score-fill" style="width: ${scorePercent}%"></div>
                    </div>
                </div>
                ${desc ? `<p>${escapeHtml(desc)}</p>` : ''}
            </div>
        `;
    },

    renderDesignScoreBlock(designScore) {
        return this.renderScoreWithDescriptionBlock(
            designScore,
            'Оценка дизайна сайта',
            '<rect x="3" y="3" width="18" height="18" rx="2" ry="2"/><path d="M3 9h18M9 21V9"/>'
        );
    },

    renderAnimationPotentialBlock(animationPotential) {
        return this.renderScoreWithDescriptionBlock(
            animationPotential,
            'Потенциал для анимационного ролика',
            '<polygon points="23 7 16 12 23 17 23 7"/><rect x="1" y="5" width="15" height="14" rx="2" ry="2"/>'
        );
    },

    renderContentToneBlock(items) {
        if (!items || !items.length) return '';
        const labels = ['Характер тона', 'Акценты сообщения', 'Страхи и боли аудитории'];
        let body = '';
        items.forEach((raw, i) => {
            const t = String(raw || '').trim();
            if (!t) return;
            const lab = labels[i] || `Пункт ${i + 1}`;
            body += `<p class="content-tone-item"><span class="content-tone-label">${escapeHtml(lab)}</span> ${escapeHtml(t)}</p>`;
        });
        if (!body) return '';
        return `
            <div class="result-block">
                <h3>
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                        <path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20"/>
                        <path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z"/>
                    </svg>
                    Тон и фокус контента
                </h3>
                <div class="content-tone-body">${body}</div>
            </div>
        `;
    },

    renderTrustExpertiseBlock(text) {
        const t = String(text || '').trim();
        if (!t) return '';
        return `
            <div class="result-block">
                <h3>
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                        <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/>
                    </svg>
                    Доверие и экспертиза
                </h3>
                <p>${escapeHtml(t)}</p>
            </div>
        `;
    },

    renderColorPaletteBlock(text) {
        const t = String(text || '').trim();
        if (!t) return '';
        return `
            <div class="result-block">
                <h3>
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                        <circle cx="13.5" cy="6.5" r=".5" fill="currentColor"/>
                        <circle cx="17.5" cy="10.5" r=".5" fill="currentColor"/>
                        <circle cx="8.5" cy="7.5" r=".5" fill="currentColor"/>
                        <circle cx="6.5" cy="12.5" r=".5" fill="currentColor"/>
                        <path d="M12 2C6.5 2 2 6.5 2 12s4.5 10 10 10c.926 0 1.648-.746 1.648-1.688 0-.437-.18-.835-.437-1.125-.29-.289-.438-.652-.438-1.125a1.64 1.64 0 0 1 1.668-1.668h1.996c3.051 0 5.555-2.503 5.555-5.554C21.965 6.012 17.461 2 12 2z"/>
                    </svg>
                    Палитра и ассоциации
                </h3>
                <p>${escapeHtml(t)}</p>
            </div>
        `;
    },

    renderTextAnalysis(analysis) {
        return `
            ${this.renderDesignScoreBlock(analysis.design_score)}
            ${this.renderResultBlock('Бонусы и акции', analysis.bonuses, 'unique')}
            ${this.renderTrustExpertiseBlock(analysis.trust_and_expertise)}
            ${this.renderContentToneBlock(analysis.content_tone)}
            ${this.renderAnimationPotentialBlock(analysis.animation_potential)}
            ${this.renderResultBlock('Сильные стороны', analysis.strengths, 'strengths')}
            ${this.renderResultBlock('Слабые стороны', analysis.weaknesses, 'weaknesses')}
            ${this.renderResultBlock('Уникальные предложения', analysis.unique_offers, 'unique')}
            ${this.renderResultBlock('Рекомендации', analysis.recommendations, 'recommendations')}
            ${analysis.summary ? `
                <div class="result-block result-summary">
                    <h3>
                        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                            <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/>
                            <polyline points="14 2 14 8 20 8"/>
                        </svg>
                        Резюме
                    </h3>
                    <p>${escapeHtml(analysis.summary)}</p>
                </div>
            ` : ''}
        `;
    },
    
    renderImageAnalysis(analysis) {
        const vs = Math.max(0, Math.min(10, Number(analysis.visual_style_score)));
        const safeVs = Number.isNaN(vs) ? 0 : vs;
        const scorePercent = (safeVs / 10) * 100;
        
        return `
            <div class="result-block">
                <h3>
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                        <rect x="3" y="3" width="18" height="18" rx="2" ry="2"/>
                        <circle cx="8.5" cy="8.5" r="1.5"/>
                        <polyline points="21 15 16 10 5 21"/>
                    </svg>
                    Описание изображения
                </h3>
                <p>${escapeHtml(analysis.description || '')}</p>
            </div>
            
            ${this.renderColorPaletteBlock(analysis.color_palette)}
            
            <div class="result-block">
                <h3>
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                        <polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/>
                    </svg>
                    Оценка визуального стиля
                </h3>
                <div class="score-display">
                    <span class="score-value">${safeVs}/10</span>
                    <div class="score-bar">
                        <div class="score-fill" style="width: ${scorePercent}%"></div>
                    </div>
                </div>
                <p>${escapeHtml(analysis.visual_style_analysis || '')}</p>
            </div>
            
            ${this.renderAnimationPotentialBlock(analysis.animation_potential)}
            
            ${this.renderResultBlock('Маркетинговые инсайты', analysis.marketing_insights, 'insights')}
            ${this.renderResultBlock('Рекомендации', analysis.recommendations, 'recommendations')}
        `;
    },
    
    renderParsedContent(data) {
        const parsed = data;
        
        return `
            <div class="parsed-content">
                <div class="label">URL:</div>
                <div class="value">${escapeHtml(parsed.url)}</div>
                
                <div class="label">Title:</div>
                <div class="value">${escapeHtml(parsed.title || 'Не найден')}</div>
                
                <div class="label">H1:</div>
                <div class="value">${escapeHtml(parsed.h1 || 'Не найден')}</div>
                
                <div class="label">Первый абзац:</div>
                <div class="value">${escapeHtml(parsed.first_paragraph || 'Не найден')}</div>
            </div>
            
            ${parsed.analysis ? this.renderTextAnalysis(parsed.analysis) : ''}
        `;
    },

    renderParseBatchSummary(batch) {
        const ok = batch.succeeded ?? 0;
        const fail = batch.failed ?? 0;
        const total = batch.total ?? 0;
        let html = `
            <div class="result-block batch-summary">
                <h3>Пакетный анализ конкурентов</h3>
                <p class="batch-stats">Обработано сайтов: <strong>${total}</strong>, успешно: <strong>${ok}</strong>, с ошибкой: <strong>${fail}</strong></p>
            </div>
        `;
        const results = batch.results || [];
        for (let i = 0; i < results.length; i++) {
            const item = results[i];
            const safeUrl = escapeHtml(item.url);
            if (item.success && item.data) {
                html += `
                    <div class="batch-site-block">
                        <h4 class="batch-site-title">${i + 1}. ${safeUrl}</h4>
                        ${this.renderParsedContent(item.data)}
                    </div>
                `;
            } else {
                const err = escapeHtml(item.error || 'Неизвестная ошибка');
                html += `
                    <div class="batch-site-block batch-site-block--error">
                        <h4 class="batch-site-title">${i + 1}. ${safeUrl}</h4>
                        <div class="error-message"><span>${err}</span></div>
                    </div>
                `;
            }
        }
        return html;
    },
    
    renderFromHistoryItem(item) {
        const fr = parseFullResponse(item.full_response);
        if (!fr) {
            const excerpt = escapeHtml(item.response_summary || '');
            this.showHistoryDetail(`
                <div class="result-block history-detail-note">
                    <h3>Запись из истории</h3>
                    <p>Полный ответ сохраняется для новых запросов. Доступна только краткая выдержка:</p>
                    <p class="history-excerpt">${excerpt}</p>
                </div>
            `);
            return;
        }
        const type = item.request_type;
        if (fr.success === false) {
            this.showHistoryDetail(`
                <div class="error-message"><span>${escapeHtml(fr.error || 'Ошибка в сохранённом ответе')}</span></div>
            `);
            return;
        }
        if (type === 'text' && fr.analysis) {
            this.showHistoryDetail(this.renderTextAnalysis(fr.analysis));
            return;
        }
        if (type === 'image' && fr.analysis) {
            this.showHistoryDetail(this.renderImageAnalysis(fr.analysis));
            return;
        }
        if (type === 'parse' && fr.data) {
            this.showHistoryDetail(this.renderParsedContent(fr.data));
            return;
        }
        this.showHistoryDetail(`
            <div class="error-message"><span>Не удалось отобразить сохранённый ответ.</span></div>
        `);
    },
    
    renderResultBlock(title, items, type) {
        if (!items || items.length === 0) return '';
        
        const icons = {
            strengths: '<path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"/><polyline points="22 4 12 14.01 9 11.01"/>',
            weaknesses: '<circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/>',
            unique: '<polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/>',
            recommendations: '<circle cx="12" cy="12" r="10"/><path d="M9.09 9a3 3 0 0 1 5.83 1c0 2-3 3-3 3"/><line x1="12" y1="17" x2="12.01" y2="17"/>',
            insights: '<path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/>'
        };
        
        return `
            <div class="result-block">
                <h3>
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                        ${icons[type] || icons.recommendations}
                    </svg>
                    ${title}
                </h3>
                <ul>
                    ${items.map(item => `<li>${item}</li>`).join('')}
                </ul>
            </div>
        `;
    },
    
    async loadHistory() {
        this.hideHistoryDetail();
        try {
            const data = await api.getHistory();
            const items = data.items != null ? data.items : [];
            this.renderHistory(items);
        } catch (error) {
            console.error('Failed to load history:', error);
        }
    },
    
    renderHistory(items) {
        state.historyItems = items || [];
        if (!items || items.length === 0) {
            elements.historyList.innerHTML = `
                <div class="history-empty">
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                        <circle cx="12" cy="12" r="10"/>
                        <polyline points="12 6 12 12 16 14"/>
                    </svg>
                    <p>История пуста</p>
                </div>
            `;
            return;
        }
        
        const icons = {
            text: '<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/>',
            image: '<rect x="3" y="3" width="18" height="18" rx="2" ry="2"/><circle cx="8.5" cy="8.5" r="1.5"/><polyline points="21 15 16 10 5 21"/>',
            parse: '<circle cx="12" cy="12" r="10"/><line x1="2" y1="12" x2="22" y2="12"/><path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z"/>'
        };
        
        const typeLabels = {
            text: 'Анализ текста',
            image: 'Анализ изображения',
            parse: 'Парсинг сайта'
        };
        
        elements.historyList.innerHTML = items.map(item => {
            const date = new Date(item.timestamp);
            const timeStr = date.toLocaleString('ru-RU', {
                day: '2-digit',
                month: '2-digit',
                hour: '2-digit',
                minute: '2-digit'
            });
            
            return `
                <div class="history-item" role="button" tabindex="0" data-history-id="${escapeHtml(item.id)}"
                     title="Нажмите, чтобы открыть полный ответ">
                    <div class="history-icon">
                        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                            ${icons[item.request_type] || icons.text}
                        </svg>
                    </div>
                    <div class="history-content">
                        <div class="history-type">${typeLabels[item.request_type] || item.request_type}</div>
                        <div class="history-summary">${escapeHtml(item.request_summary)}</div>
                    </div>
                    <div class="history-time">${timeStr}</div>
                </div>
            `;
        }).join('');
    }
};

// === Event Handlers ===
const handlers = {
    // Navigation
    handleNavClick(e) {
        const btn = e.target.closest('.nav-btn');
        if (btn) {
            ui.showTab(btn.dataset.tab);
        }
    },
    
    // Text analysis
    async handleAnalyzeText() {
        const text = elements.competitorText.value.trim();
        
        if (text.length < 10) {
            ui.showError('Введите текст минимум 10 символов для анализа');
            return;
        }
        
        ui.showLoading();
        
        try {
            const result = await api.analyzeText(text);
            
            if (result.success && result.analysis) {
                ui.showResults(ui.renderTextAnalysis(result.analysis));
            } else {
                ui.showError(result.error || 'Произошла ошибка при анализе');
            }
        } catch (error) {
            ui.showError('Ошибка соединения с сервером');
            console.error(error);
        } finally {
            ui.hideLoading();
        }
    },
    
    // Image upload
    handleUploadClick() {
        elements.imageInput.click();
    },
    
    handleImageSelect(e) {
        const file = e.target.files[0];
        if (file) {
            this.processImage(file);
        }
    },
    
    handleDragOver(e) {
        e.preventDefault();
        elements.uploadZone.classList.add('dragover');
    },
    
    handleDragLeave(e) {
        e.preventDefault();
        elements.uploadZone.classList.remove('dragover');
    },
    
    handleDrop(e) {
        e.preventDefault();
        elements.uploadZone.classList.remove('dragover');
        
        const file = e.dataTransfer.files[0];
        if (file && file.type.startsWith('image/')) {
            this.processImage(file);
        }
    },
    
    processImage(file) {
        state.selectedImage = file;
        
        const reader = new FileReader();
        reader.onload = (e) => {
            elements.imagePreview.src = e.target.result;
            elements.previewContainer.hidden = false;
            elements.uploadZone.querySelector('.upload-content').hidden = true;
            elements.analyzeImageBtn.disabled = false;
        };
        reader.readAsDataURL(file);
    },
    
    handleRemoveImage() {
        state.selectedImage = null;
        elements.imageInput.value = '';
        elements.imagePreview.src = '';
        elements.previewContainer.hidden = true;
        elements.uploadZone.querySelector('.upload-content').hidden = false;
        elements.analyzeImageBtn.disabled = true;
    },
    
    async handleAnalyzeImage() {
        if (!state.selectedImage) {
            ui.showError('Выберите изображение для анализа');
            return;
        }
        
        ui.showLoading();
        
        try {
            const result = await api.analyzeImage(state.selectedImage);
            
            if (result.success && result.analysis) {
                ui.showResults(ui.renderImageAnalysis(result.analysis));
            } else {
                ui.showError(result.error || 'Произошла ошибка при анализе изображения');
            }
        } catch (error) {
            ui.showError('Ошибка соединения с сервером');
            console.error(error);
        } finally {
            ui.hideLoading();
        }
    },
    
    // Parse demo
    async handleParse() {
        let url = elements.urlInput.value.trim();
        
        if (!url) {
            ui.showError('Введите URL сайта для парсинга');
            return;
        }
        
        // Add protocol if missing
        if (!url.startsWith('http://') && !url.startsWith('https://')) {
            url = 'https://' + url;
        }
        
        ui.showLoading();
        
        try {
            const result = await api.parseDemo(url);
            
            if (result.success && result.data) {
                ui.showResults(ui.renderParsedContent(result.data));
            } else {
                ui.showError(result.error || 'Не удалось распарсить сайт');
            }
        } catch (error) {
            ui.showError('Ошибка соединения с сервером');
            console.error(error);
        } finally {
            ui.hideLoading();
        }
    },

    async handleParseAll() {
        if (
            !confirm(
                'Запустить парсинг и AI-анализ для всех сайтов конкурентов из конфигурации? Это может занять несколько минут.'
            )
        ) {
            return;
        }

        ui.showLoading();

        try {
            const batch = await api.parseDemoBatch();

            if (batch.results != null) {
                ui.showResults(ui.renderParseBatchSummary(batch));
            } else {
                ui.showError('Некорректный ответ сервера при пакетном парсинге');
            }
        } catch (error) {
            ui.showError(error.message || 'Ошибка соединения с сервером');
            console.error(error);
        } finally {
            ui.hideLoading();
        }
    },
    
    // History
    async handleClearHistory() {
        if (!confirm('Вы уверены, что хотите очистить историю?')) {
            return;
        }
        
        try {
            await api.clearHistory();
            ui.hideHistoryDetail();
            ui.renderHistory([]);
        } catch (error) {
            console.error('Failed to clear history:', error);
        }
    },
    
    handleHistoryItemClick(e) {
        if (e.target.closest('#parse-all-btn')) return;
        const row = e.target.closest('.history-item');
        if (!row) return;
        if (!elements.historyList || !elements.historyList.contains(row)) return;
        const id = row.getAttribute('data-history-id') || row.dataset.historyId;
        if (!id) return;
        e.preventDefault();
        const item = state.historyItems.find((i) => String(i.id) === String(id));
        if (item) ui.renderFromHistoryItem(item);
    },
    
    handleHistoryKeydown(e) {
        if (e.key !== 'Enter' && e.key !== ' ') return;
        const row = e.target.closest('.history-item');
        if (!row) return;
        const id = row.getAttribute('data-history-id') || row.dataset.historyId;
        if (!id) return;
        e.preventDefault();
        const item = state.historyItems.find((i) => String(i.id) === String(id));
        if (item) ui.renderFromHistoryItem(item);
    },
    
    // Results
    handleCloseResults() {
        ui.hideResults();
    }
};

// === Initialize ===
function init() {
    // Navigation
    elements.navButtons.forEach(btn => {
        btn.addEventListener('click', handlers.handleNavClick.bind(handlers));
    });
    
    // Text analysis
    elements.analyzeTextBtn.addEventListener('click', handlers.handleAnalyzeText.bind(handlers));
    
    // Image upload
    elements.uploadZone.addEventListener('click', handlers.handleUploadClick.bind(handlers));
    elements.imageInput.addEventListener('change', handlers.handleImageSelect.bind(handlers));
    elements.uploadZone.addEventListener('dragover', handlers.handleDragOver.bind(handlers));
    elements.uploadZone.addEventListener('dragleave', handlers.handleDragLeave.bind(handlers));
    elements.uploadZone.addEventListener('drop', handlers.handleDrop.bind(handlers));
    elements.removeImageBtn.addEventListener('click', handlers.handleRemoveImage.bind(handlers));
    elements.analyzeImageBtn.addEventListener('click', handlers.handleAnalyzeImage.bind(handlers));
    
    // Parse demo
    elements.parseBtn.addEventListener('click', handlers.handleParse.bind(handlers));
    if (elements.parseAllBtn) {
        elements.parseAllBtn.addEventListener('click', handlers.handleParseAll.bind(handlers));
    }
    elements.urlInput.addEventListener('keypress', (e) => {
        if (e.key === 'Enter') handlers.handleParse.call(handlers);
    });
    
    // History (клик — делегирование на body, чтобы срабатывало после любой перерисовки списка)
    elements.clearHistoryBtn.addEventListener('click', handlers.handleClearHistory.bind(handlers));
    document.body.addEventListener('click', handlers.handleHistoryItemClick.bind(handlers));
    elements.historyList.addEventListener('keydown', handlers.handleHistoryKeydown.bind(handlers));
    if (elements.closeHistoryDetailBtn) {
        elements.closeHistoryDetailBtn.addEventListener('click', () => ui.hideHistoryDetail());
    }
    
    // Results
    elements.closeResultsBtn.addEventListener('click', handlers.handleCloseResults.bind(handlers));
    
    // Show default tab
    ui.showTab('text');
}

// Start app
document.addEventListener('DOMContentLoaded', init);

