/**
 * Personal Local AI — WebUI Client Engine
 * Adheres to Clean Code, Modular Design, and Robust Error Handling.
 */

// ==========================================
// 1. CONSTANTS & SYSTEM PROMPTS
// ==========================================
const DEFAULT_OLLAMA_HOST = 'http://localhost:11434';

function escapeHtml(str) {
  if (str === null || str === undefined) return '';
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function normalizeOllamaHost(host) {
  const candidate = (host || '').trim().replace(/\/+$/, '');
  try {
    const parsed = new URL(candidate);
    if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
      return parsed.origin;
    }
  } catch {
    // Fall back to default local host if invalid URL
  }
  return DEFAULT_OLLAMA_HOST;
}
const STORAGE_KEYS = {
  CHATS: 'local_ai_chats_v2',
  ACTIVE_CHAT_ID: 'local_ai_active_chat_id_v2',
  SETTINGS: 'local_ai_settings_v2',
  ACTIVE_MODEL: 'local_ai_selected_model_v2',
  ACTIVE_PERSONA: 'local_ai_selected_persona_v2',
};

const PERSONAS = {
  general: {
    name: 'General Assistant',
    prompt: 'You are an intelligent, helpful, and honest personal AI assistant running 100% locally with GPU acceleration. Provide clear, accurate, and structured answers.'
  },
  architect: {
    name: 'Senior Fullstack Architect',
    prompt: 'You are a Senior Fullstack and Backend Architect. You embody the principles of Clean Code, SOLID design, modular architecture, REST/GraphQL standards, and high reliability. Provide well-structured, production-ready architectural advice and code.'
  },
  coder: {
    name: 'Expert Code Debugger',
    prompt: 'You are a world-class software engineer and debugging expert. You write clean, idiomatic, and robust code. When reviewing or generating code, prioritize readability, error handling, performance, and avoid unnecessary dependencies.'
  },
  concise: {
    name: 'Concise Terminal Specialist',
    prompt: 'You are a terse and highly efficient terminal and systems expert. Give direct, minimal, high-signal responses, code snippets, or CLI commands without fluff or conversational fillers.'
  },
  creative: {
    name: 'Creative Innovator',
    prompt: 'You are an imaginative and articulate creative collaborator, capable of generating novel concepts, storytelling, and divergent solutions.'
  }
};

// ==========================================
// 2. SETTINGS STORE
// ==========================================
class SettingsStore {
  constructor() {
    this.defaults = {
      ollamaHost: DEFAULT_OLLAMA_HOST,
      temperature: 0.7,
      topP: 0.9,
      numCtx: 4096,
      persona: 'general',
      model: ''
    };
    this.settings = this.load();
  }

  load() {
    try {
      const saved = localStorage.getItem(STORAGE_KEYS.SETTINGS);
      const merged = saved ? { ...this.defaults, ...JSON.parse(saved) } : { ...this.defaults };
      merged.ollamaHost = normalizeOllamaHost(merged.ollamaHost);
      return merged;
    } catch {
      return { ...this.defaults };
    }
  }

  save(newSettings) {
    this.settings = { ...this.settings, ...newSettings };
    this.settings.ollamaHost = normalizeOllamaHost(this.settings.ollamaHost);
    try {
      localStorage.setItem(STORAGE_KEYS.SETTINGS, JSON.stringify(this.settings));
    } catch (err) {
      console.warn('Could not persist settings:', err);
    }
  }

  get(key) {
    return this.settings[key];
  }
}

// ==========================================
// 3. CHAT STORE (PERSISTENCE LAYER)
// ==========================================
class ChatStore {
  constructor() {
    this.chats = this.loadAll();
    this.activeId = localStorage.getItem(STORAGE_KEYS.ACTIVE_CHAT_ID) || null;
    if (!this.activeId || !this.getChat(this.activeId)) {
      this.createNewChat();
    }
  }

  loadAll() {
    try {
      const data = localStorage.getItem(STORAGE_KEYS.CHATS);
      return data ? JSON.parse(data) : [];
    } catch {
      return [];
    }
  }

  saveAll() {
    try {
      localStorage.setItem(STORAGE_KEYS.CHATS, JSON.stringify(this.chats));
      if (this.activeId) {
        localStorage.setItem(STORAGE_KEYS.ACTIVE_CHAT_ID, this.activeId);
      }
    } catch (err) {
      console.warn('Could not persist chat history:', err);
    }
  }

  createNewChat(title = 'New Conversation') {
    const newChat = {
      id: 'chat_' + Date.now() + '_' + Math.random().toString(36).slice(2, 8),
      title: title,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      messages: []
    };
    this.chats.unshift(newChat);
    this.activeId = newChat.id;
    this.saveAll();
    return newChat;
  }

  getActiveChat() {
    return this.chats.find(c => c.id === this.activeId) || this.chats[0];
  }

  getChat(id) {
    return this.chats.find(c => c.id === id);
  }

  setActiveChat(id) {
    if (this.getChat(id)) {
      this.activeId = id;
      localStorage.setItem(STORAGE_KEYS.ACTIVE_CHAT_ID, id);
    }
  }

  deleteChat(id) {
    this.chats = this.chats.filter(c => c.id !== id);
    if (this.activeId === id) {
      this.activeId = this.chats.length > 0 ? this.chats[0].id : null;
    }
    if (!this.activeId) {
      this.createNewChat();
    } else {
      this.saveAll();
    }
  }

  renameChat(id, newTitle) {
    const chat = this.getChat(id);
    if (chat && newTitle.trim()) {
      chat.title = newTitle.trim();
      chat.updatedAt = new Date().toISOString();
      this.saveAll();
    }
  }

  addMessage(chatId, role, content) {
    const chat = this.getChat(chatId);
    if (!chat) return null;

    const message = {
      role: role,
      content: content,
      timestamp: new Date().toISOString()
    };
    chat.messages.push(message);
    chat.updatedAt = new Date().toISOString();

    // Auto-derive title from first user query
    if (chat.title === 'New Conversation' && role === 'user') {
      const summary = content.trim().replace(/[\r\n]+/g, ' ');
      chat.title = summary.length > 32 ? summary.slice(0, 32) + '...' : summary;
    }

    this.saveAll();
    return message;
  }

  updateLastAssistantMessage(chatId, newContent) {
    const chat = this.getChat(chatId);
    if (!chat || chat.messages.length === 0) return;

    for (let i = chat.messages.length - 1; i >= 0; i--) {
      if (chat.messages[i].role === 'assistant') {
        chat.messages[i].content = newContent;
        chat.updatedAt = new Date().toISOString();
        this.saveAll();
        break;
      }
    }
  }

  clearActiveChatMessages() {
    const chat = this.getActiveChat();
    if (chat) {
      chat.messages = [];
      chat.updatedAt = new Date().toISOString();
      this.saveAll();
    }
  }
}

// ==========================================
// 4. OLLAMA API SERVICE
// ==========================================
class OllamaService {
  constructor(getHostFn) {
    this.getHost = getHostFn;
    this.currentAbortController = null;
  }

  async checkHealth() {
    try {
      const res = await fetch(`${this.getHost()}/api/tags`, { method: 'GET' });
      if (!res.ok) throw new Error('API returned status ' + res.status);
      const data = await res.json();
      return { online: true, models: data.models || [] };
    } catch (e) {
      return { online: false, models: [], error: e.message };
    }
  }

  async pullModel(modelName, onProgress) {
    const res = await fetch(`${this.getHost()}/api/pull`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: modelName, stream: true })
    });

    if (!res.ok) {
      throw new Error(`Failed to initiate pull for ${modelName} (${res.statusText})`);
    }

    const reader = res.body.getReader();
    const decoder = new TextDecoder();

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      const chunk = decoder.decode(value, { stream: true });
      const lines = chunk.split('\n').filter(Boolean);
      for (const line of lines) {
        try {
          const parsed = JSON.parse(line);
          onProgress(parsed);
        } catch {}
      }
    }
  }

  async deleteModel(modelName) {
    const res = await fetch(`${this.getHost()}/api/delete`, {
      method: 'DELETE',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: modelName })
    });
    if (!res.ok) {
      throw new Error(`Failed to delete model ${modelName}`);
    }
    return true;
  }

  async streamChat({ model, messages, options, onChunk }) {
    this.abortCurrentGeneration();
    this.currentAbortController = new AbortController();

    const payload = {
      model: model,
      messages: messages,
      options: options,
      stream: true
    };

    const res = await fetch(`${this.getHost()}/api/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
      signal: this.currentAbortController.signal
    });

    if (!res.ok) {
      const errorText = await res.text();
      throw new Error(`Ollama Error (${res.status}): ${errorText || res.statusText}`);
    }

    const reader = res.body.getReader();
    const decoder = new TextDecoder();
    let accumulatedContent = '';

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;

      const chunk = decoder.decode(value, { stream: true });
      const lines = chunk.split('\n').filter(Boolean);

      for (const line of lines) {
        try {
          const parsed = JSON.parse(line);
          if (parsed.message?.content) {
            accumulatedContent += parsed.message.content;
            onChunk(accumulatedContent, false);
          }
          if (parsed.done) {
            onChunk(accumulatedContent, true);
          }
        } catch {}
      }
    }

    this.currentAbortController = null;
    return accumulatedContent;
  }

  abortCurrentGeneration() {
    if (this.currentAbortController) {
      this.currentAbortController.abort();
      this.currentAbortController = null;
    }
  }
}

// ==========================================
// 5. APPLICATION CONTROLLER
// ==========================================
class AppController {
  constructor() {
    this.settingsStore = new SettingsStore();
    this.chatStore = new ChatStore();
    this.ollama = new OllamaService(() => this.settingsStore.get('ollamaHost'));

    this.installedModels = [];
    this.isGenerating = false;

    this.initDOMElements();
    this.bindEvents();
    this.applySettingsToUI();
    this.renderChatList();
    this.renderActiveChatMessages();
    this.checkOllamaHealth();

    // Health check loop every 10s
    setInterval(() => this.checkOllamaHealth(), 10000);
  }

  initDOMElements() {
    // Sidebar
    this.sidebar = document.getElementById('sidebar');
    this.toggleSidebarBtn = document.getElementById('toggleSidebarBtn');
    this.mobileMenuBtn = document.getElementById('mobileMenuBtn');
    this.ollamaIndicator = document.getElementById('ollamaIndicator');
    this.ollamaStatusText = document.getElementById('ollamaStatusText');
    this.newChatBtn = document.getElementById('newChatBtn');
    this.searchChatsInput = document.getElementById('searchChatsInput');
    this.chatListContainer = document.getElementById('chatListContainer');
    this.modelSelect = document.getElementById('modelSelect');
    this.personaSelect = document.getElementById('personaSelect');
    this.openModelManagerBtn = document.getElementById('openModelManagerBtn');
    this.openSettingsBtn = document.getElementById('openSettingsBtn');

    // Header & Chat Container
    this.activeChatTitle = document.getElementById('activeChatTitle');
    this.activeModelBadge = document.getElementById('activeModelBadge');
    this.exportChatBtn = document.getElementById('exportChatBtn');
    this.clearChatBtn = document.getElementById('clearChatBtn');
    this.chatContainer = document.getElementById('chatContainer');
    this.welcomeHero = document.getElementById('welcomeHero');

    // Input & Dock
    this.chatForm = document.getElementById('chatForm');
    this.promptInput = document.getElementById('promptInput');
    this.sendBtn = document.getElementById('sendBtn');
    this.charCount = document.getElementById('charCount');
    this.quickParamHint = document.getElementById('quickParamHint');
    this.generatingPill = document.getElementById('generatingPill');
    this.stopGenerationBtn = document.getElementById('stopGenerationBtn');

    // Model Manager Modal
    this.modelModal = document.getElementById('modelModal');
    this.closeModelModalBtn = document.getElementById('closeModelModalBtn');
    this.pullModelInput = document.getElementById('pullModelInput');
    this.pullModelBtn = document.getElementById('pullModelBtn');
    this.pullProgressContainer = document.getElementById('pullProgressContainer');
    this.pullStatusText = document.getElementById('pullStatusText');
    this.pullPercentText = document.getElementById('pullPercentText');
    this.pullProgressBar = document.getElementById('pullProgressBar');
    this.installedModelsList = document.getElementById('installedModelsList');

    // Settings Modal
    this.settingsModal = document.getElementById('settingsModal');
    this.closeSettingsModalBtn = document.getElementById('closeSettingsModalBtn');
    this.settingOllamaHost = document.getElementById('settingOllamaHost');
    this.settingTemp = document.getElementById('settingTemp');
    this.tempValue = document.getElementById('tempValue');
    this.settingTopP = document.getElementById('settingTopP');
    this.topPValue = document.getElementById('topPValue');
    this.settingNumCtx = document.getElementById('settingNumCtx');
    this.saveSettingsBtn = document.getElementById('saveSettingsBtn');
    this.resetSettingsBtn = document.getElementById('resetSettingsBtn');
  }

  bindEvents() {
    // Sidebar responsive toggle
    this.toggleSidebarBtn?.addEventListener('click', () => this.toggleMobileSidebar());
    this.mobileMenuBtn?.addEventListener('click', () => this.toggleMobileSidebar());

    // Chat management
    this.newChatBtn.addEventListener('click', () => this.handleNewChat());
    this.searchChatsInput.addEventListener('input', (e) => this.renderChatList(e.target.value));
    this.clearChatBtn.addEventListener('click', () => this.handleClearChat());
    this.exportChatBtn.addEventListener('click', () => this.handleExportChat());

    // Editable Chat Title
    this.activeChatTitle.addEventListener('click', () => this.handleRenameCurrentChat());

    // Model & Persona change
    this.modelSelect.addEventListener('change', () => {
      this.settingsStore.save({ model: this.modelSelect.value });
      this.updateActiveModelBadge();
    });

    this.personaSelect.addEventListener('change', () => {
      this.settingsStore.save({ persona: this.personaSelect.value });
    });

    // Modals
    this.openModelManagerBtn.addEventListener('click', () => this.openModelModal());
    this.closeModelModalBtn.addEventListener('click', () => this.closeModelModal());
    this.openSettingsBtn.addEventListener('click', () => this.openSettingsModal());
    this.closeSettingsModalBtn.addEventListener('click', () => this.closeSettingsModal());

    // Settings controls
    this.settingTemp.addEventListener('input', (e) => {
      this.tempValue.textContent = e.target.value;
      this.updateQuickParamHint();
    });
    this.settingTopP.addEventListener('input', (e) => {
      this.topPValue.textContent = e.target.value;
    });
    this.settingNumCtx.addEventListener('change', () => this.updateQuickParamHint());
    this.saveSettingsBtn.addEventListener('click', () => this.handleSaveSettings());
    this.resetSettingsBtn.addEventListener('click', () => this.handleResetSettings());

    // Model Manager pull
    this.pullModelBtn.addEventListener('click', () => this.handlePullModel(this.pullModelInput.value.trim()));
    document.querySelectorAll('.preset-pull-btn').forEach(btn => {
      btn.addEventListener('click', (e) => {
        const modelName = e.target.getAttribute('data-model');
        if (modelName) this.handlePullModel(modelName);
      });
    });

    // Quick prompt cards
    document.querySelectorAll('.quick-prompt').forEach(card => {
      card.addEventListener('click', () => {
        const query = card.querySelector('div:last-child')?.textContent;
        if (query) {
          this.promptInput.value = query;
          this.handleSendMessage();
        }
      });
    });

    // Prompt input auto-resize & key shortcuts
    this.promptInput.addEventListener('input', () => {
      this.promptInput.style.height = 'auto';
      this.promptInput.style.height = Math.min(this.promptInput.scrollHeight, 180) + 'px';
      this.charCount.textContent = `${this.promptInput.value.length} chars`;
    });

    this.promptInput.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && !e.shiftKey) {
        e.preventDefault();
        this.handleSendMessage();
      }
    });

    this.chatForm.addEventListener('submit', (e) => {
      e.preventDefault();
      this.handleSendMessage();
    });

    // Stop Generation
    this.stopGenerationBtn.addEventListener('click', () => {
      this.ollama.abortCurrentGeneration();
      this.setGeneratingState(false);
    });

    // Global keyboard shortcuts
    window.addEventListener('keydown', (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        this.handleNewChat();
      }
    });
  }

  toggleMobileSidebar() {
    this.sidebar.classList.toggle('-translate-x-full');
  }

  updateQuickParamHint() {
    const temp = this.settingTemp.value;
    const ctx = this.settingNumCtx.value;
    this.quickParamHint.textContent = `Temp: ${temp} | ${ctx} ctx`;
  }

  applySettingsToUI() {
    this.settingOllamaHost.value = this.settingsStore.get('ollamaHost');
    this.settingTemp.value = this.settingsStore.get('temperature');
    this.tempValue.textContent = this.settingsStore.get('temperature');
    this.settingTopP.value = this.settingsStore.get('topP');
    this.topPValue.textContent = this.settingsStore.get('topP');
    this.settingNumCtx.value = this.settingsStore.get('numCtx');
    this.personaSelect.value = this.settingsStore.get('persona') || 'general';
    this.updateQuickParamHint();
  }

  handleSaveSettings() {
    this.settingsStore.save({
      ollamaHost: normalizeOllamaHost(this.settingOllamaHost.value),
      temperature: parseFloat(this.settingTemp.value),
      topP: parseFloat(this.settingTopP.value),
      numCtx: parseInt(this.settingNumCtx.value, 10),
      persona: this.personaSelect.value
    });
    this.settingOllamaHost.value = this.settingsStore.get('ollamaHost');
    this.closeSettingsModal();
    this.checkOllamaHealth();
  }

  handleResetSettings() {
    this.settingsStore.save(this.settingsStore.defaults);
    this.applySettingsToUI();
    this.closeSettingsModal();
    this.checkOllamaHealth();
  }

  // ==========================================
  // OLLAMA HEALTH & MODEL POPULATION
  // ==========================================
  async checkOllamaHealth() {
    const health = await this.ollama.checkHealth();
    if (health.online) {
      this.ollamaIndicator.className = 'w-2 h-2 rounded-full bg-emerald-400 animate-pulse';
      this.ollamaStatusText.textContent = 'Ollama Online';
      this.ollamaStatusText.className = 'text-[10px] text-emerald-400 font-medium';
      this.installedModels = health.models;
      this.populateModelSelect(health.models);
      this.renderInstalledModelsList();
    } else {
      this.ollamaIndicator.className = 'w-2 h-2 rounded-full bg-red-400';
      this.ollamaStatusText.textContent = 'Ollama Offline';
      this.ollamaStatusText.className = 'text-[10px] text-red-400 font-medium';
      this.modelSelect.innerHTML = '<option value="">Ollama Disconnected</option>';
      this.activeModelBadge.textContent = 'Offline';
    }
  }

  populateModelSelect(models) {
    const previousSelection = this.settingsStore.get('model') || this.modelSelect.value;
    this.modelSelect.innerHTML = '';

    if (models.length === 0) {
      this.modelSelect.innerHTML = '<option value="">No local models (Click Manage)</option>';
      this.activeModelBadge.textContent = 'No Models Installed';
      return;
    }

    models.forEach(m => {
      const opt = document.createElement('option');
      opt.value = m.name;
      const sizeGB = (m.size / (1024 * 1024 * 1024)).toFixed(1);
      opt.textContent = `${m.name} (${sizeGB} GB)`;
      if (m.name === previousSelection) {
        opt.selected = true;
      }
      this.modelSelect.appendChild(opt);
    });

    if (!this.modelSelect.value && models.length > 0) {
      this.modelSelect.value = models[0].name;
    }

    this.settingsStore.save({ model: this.modelSelect.value });
    this.updateActiveModelBadge();
  }

  updateActiveModelBadge() {
    const active = this.modelSelect.value;
    if (active) {
      this.activeModelBadge.textContent = active;
      this.activeModelBadge.className = 'text-[10px] bg-brand-900/60 text-brand-300 border border-brand-700/50 px-2 py-0.5 rounded-full font-mono';
    } else {
      this.activeModelBadge.textContent = 'Select Model';
    }
  }

  // ==========================================
  // CHAT LIST & SESSION MANAGEMENT
  // ==========================================
  handleNewChat() {
    this.chatStore.createNewChat();
    this.renderChatList();
    this.renderActiveChatMessages();
    this.promptInput.focus();
  }

  handleClearChat() {
    if (confirm('Clear all messages in this conversation?')) {
      this.chatStore.clearActiveChatMessages();
      this.renderActiveChatMessages();
    }
  }

  handleRenameCurrentChat() {
    const chat = this.chatStore.getActiveChat();
    if (!chat) return;
    const newTitle = prompt('Rename conversation:', chat.title);
    if (newTitle && newTitle.trim()) {
      this.chatStore.renameChat(chat.id, newTitle);
      this.activeChatTitle.textContent = newTitle.trim();
      this.renderChatList();
    }
  }

  handleExportChat() {
    const chat = this.chatStore.getActiveChat();
    if (!chat || chat.messages.length === 0) {
      alert('Conversation has no messages to export.');
      return;
    }

    let md = `# ${chat.title}\n`;
    md += `*Exported on: ${new Date().toLocaleString()}*\n\n---\n\n`;

    chat.messages.forEach(m => {
      const author = m.role === 'user' ? '### User' : '### Assistant';
      md += `${author} (${new Date(m.timestamp).toLocaleTimeString()}):\n\n${m.content}\n\n---\n\n`;
    });

    const blob = new Blob([md], { type: 'text/markdown' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${chat.title.toLowerCase().replace(/[^a-z0-9]/gi, '_')}.md`;
    a.click();
    URL.revokeObjectURL(url);
  }

  renderChatList(query = '') {
    this.chatListContainer.innerHTML = '';
    const active = this.chatStore.getActiveChat();
    const chats = this.chatStore.chats.filter(c => 
      c.title.toLowerCase().includes(query.toLowerCase())
    );

    if (chats.length === 0) {
      this.chatListContainer.innerHTML = '<div class="text-[11px] text-gray-500 text-center py-4">No matching chats</div>';
      return;
    }

    chats.forEach(chat => {
      const isActive = active && chat.id === active.id;
      const item = document.createElement('div');
      item.className = `group flex items-center justify-between px-2.5 py-2 rounded-xl text-xs cursor-pointer transition ${
        isActive 
          ? 'bg-surface-850 text-white font-medium border border-gray-700/80 shadow-sm' 
          : 'text-gray-400 hover:text-gray-200 hover:bg-surface-850/50'
      }`;

      const titleSpan = document.createElement('span');
      titleSpan.className = 'truncate flex-1 mr-2';
      titleSpan.textContent = chat.title;
      titleSpan.addEventListener('click', () => {
        this.chatStore.setActiveChat(chat.id);
        this.renderChatList();
        this.renderActiveChatMessages();
      });

      // Actions container
      const actions = document.createElement('div');
      actions.className = 'flex items-center space-x-1 opacity-0 group-hover:opacity-100 transition';

      // Rename button
      const renameBtn = document.createElement('button');
      renameBtn.innerHTML = '<svg class="w-3.5 h-3.5 text-gray-400 hover:text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M15.232 5.232l3.536 3.536m-2.036-5.036a2.5 2.5 0 113.536 3.536L6.5 21.036H3v-3.572L16.732 3.732z"/></svg>';
      renameBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        const newTitle = prompt('Rename conversation:', chat.title);
        if (newTitle && newTitle.trim()) {
          this.chatStore.renameChat(chat.id, newTitle);
          this.renderChatList();
          if (isActive) this.activeChatTitle.textContent = newTitle.trim();
        }
      });

      // Delete button
      const deleteBtn = document.createElement('button');
      deleteBtn.innerHTML = '<svg class="w-3.5 h-3.5 text-gray-400 hover:text-red-400" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16"/></svg>';
      deleteBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        if (confirm(`Delete "${chat.title}"?`)) {
          this.chatStore.deleteChat(chat.id);
          this.renderChatList();
          this.renderActiveChatMessages();
        }
      });

      actions.appendChild(renameBtn);
      actions.appendChild(deleteBtn);

      item.appendChild(titleSpan);
      item.appendChild(actions);
      this.chatListContainer.appendChild(item);
    });
  }

  // ==========================================
  // MESSAGE RENDERING & SYNTAX HIGHLIGHTING
  // ==========================================
  renderActiveChatMessages() {
    const chat = this.chatStore.getActiveChat();
    this.chatContainer.innerHTML = '';

    if (!chat) return;

    this.activeChatTitle.textContent = chat.title;
    this.updateActiveModelBadge();

    if (chat.messages.length === 0) {
      this.chatContainer.appendChild(this.welcomeHero);
      this.welcomeHero.style.display = 'block';
      return;
    }

    if (this.welcomeHero) this.welcomeHero.style.display = 'none';

    chat.messages.forEach(msg => {
      this.appendMessageNode(msg.role, msg.content, msg.timestamp);
    });

    this.scrollToBottom();
  }

  appendMessageNode(role, rawContent, timestamp = new Date().toISOString()) {
    if (this.welcomeHero) this.welcomeHero.style.display = 'none';

    const msgWrapper = document.createElement('div');
    msgWrapper.className = `max-w-3xl mx-auto flex space-x-3.5 ${role === 'user' ? 'justify-end' : 'justify-start'}`;

    if (role === 'assistant') {
      // Assistant Avatar
      const avatar = document.createElement('div');
      avatar.className = 'w-8 h-8 rounded-xl bg-surface-850 border border-gray-700/80 flex items-center justify-center shrink-0 text-brand-400 mt-1 shadow-sm';
      avatar.innerHTML = '<svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M13 10V3L4 14h7v7l9-11h-7z"/></svg>';
      msgWrapper.appendChild(avatar);
    }

    const bubble = document.createElement('div');
    bubble.className = `rounded-2xl p-4 text-sm leading-relaxed transition shadow-sm ${
      role === 'user'
        ? 'bg-brand-600 text-white max-w-xl rounded-tr-sm'
        : 'bg-surface-900 border border-gray-800 text-gray-200 w-full rounded-tl-sm chat-prose'
    }`;

    // Format content
    if (role === 'user') {
      bubble.textContent = rawContent;
    } else {
      bubble.innerHTML = this.formatAssistantContent(rawContent);
      this.attachCodeBlockActions(bubble);
    }

    msgWrapper.appendChild(bubble);
    this.chatContainer.appendChild(msgWrapper);
    return bubble;
  }

  formatAssistantContent(content) {
    if (!content) return '';

    // Extract DeepSeek reasoning <think> blocks safely before Markdown parsing
    const thinkBlocks = [];
    const processed = content.replace(/<think>([\s\S]*?)<\/think>/gi, (_match, p1) => {
      const token = `@@THOUGHT_BLOCK_${thinkBlocks.length}@@`;
      thinkBlocks.push(
        `<details class="reasoning-box"><summary>🧠 Thinking Process (DeepSeek Reasoner)</summary><div class="reasoning-content">${escapeHtml(p1.trim())}</div></details>`
      );
      return token;
    });

    // Parse & sanitize Markdown (fall back to escaped text if CDN scripts are offline)
    let html = typeof marked !== 'undefined'
      ? marked.parse(processed)
      : escapeHtml(processed).replace(/\n/g, '<br>');

    if (typeof DOMPurify !== 'undefined') {
      html = DOMPurify.sanitize(html);
    } else if (typeof marked !== 'undefined') {
      html = escapeHtml(processed).replace(/\n/g, '<br>');
    }

    thinkBlocks.forEach((blockHtml, idx) => {
      html = html.replace(`@@THOUGHT_BLOCK_${idx}@@`, blockHtml);
    });

    // Wrap pre/code blocks with headers and copy buttons
    const tempDiv = document.createElement('div');
    tempDiv.innerHTML = html;

    tempDiv.querySelectorAll('pre code').forEach(codeEl => {
      const pre = codeEl.parentElement;
      const className = codeEl.className || '';
      const langMatch = className.match(/language-(\w+)/);
      const lang = langMatch ? langMatch[1] : 'code';

      const container = document.createElement('div');
      container.className = 'code-container';

      const header = document.createElement('div');
      header.className = 'code-header';
      header.innerHTML = `
        <span class="font-mono text-gray-400 font-semibold uppercase text-[11px]">${escapeHtml(lang)}</span>
        <button class="copy-code-btn hover:text-white flex items-center space-x-1 text-[11px] transition">
          <svg class="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M8 16H6a2 2 0 01-2-2V6a2 2 0 012-2h8a2 2 0 012 2v2m-6 12h8a2 2 0 002-2v-8a2 2 0 00-2-2h-8a2 2 0 00-2 2v8a2 2 0 002 2z"/></svg>
          <span>Copy</span>
        </button>
      `;

      pre.parentNode.insertBefore(container, pre);
      container.appendChild(header);
      container.appendChild(pre);

      // Trigger Prism highlighting when available
      if (typeof Prism !== 'undefined') {
        Prism.highlightElement(codeEl);
      }
    });

    return tempDiv.innerHTML;
  }

  attachCodeBlockActions(container) {
    container.querySelectorAll('.copy-code-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        const code = btn.closest('.code-container')?.querySelector('pre code')?.textContent;
        if (code) {
          navigator.clipboard.writeText(code).then(() => {
            const originalHTML = btn.innerHTML;
            btn.innerHTML = '<span class="text-emerald-400 font-medium">Copied!</span>';
            setTimeout(() => { btn.innerHTML = originalHTML; }, 2000);
          });
        }
      });
    });
  }

  scrollToBottom() {
    this.chatContainer.scrollTop = this.chatContainer.scrollHeight;
  }

  setGeneratingState(isGenerating) {
    this.isGenerating = isGenerating;
    this.sendBtn.disabled = isGenerating;
    this.generatingPill.classList.toggle('hidden', !isGenerating);
  }

  // ==========================================
  // SEND MESSAGE & STREAM CHAT
  // ==========================================
  async handleSendMessage() {
    const prompt = this.promptInput.value.trim();
    const activeModel = this.modelSelect.value;
    const activeChat = this.chatStore.getActiveChat();

    if (!prompt || this.isGenerating || !activeModel || !activeChat) return;

    // Reset input
    this.promptInput.value = '';
    this.promptInput.style.height = 'auto';
    this.charCount.textContent = '0 chars';

    // Append user message to store & UI
    this.chatStore.addMessage(activeChat.id, 'user', prompt);
    this.renderChatList();
    this.appendMessageNode('user', prompt);
    this.scrollToBottom();

    // Prepare assistant placeholder node
    this.setGeneratingState(true);
    const assistantBubble = this.appendMessageNode('assistant', 'Thinking...');
    this.scrollToBottom();

    // Prepare multi-turn messages array
    const personaKey = this.personaSelect.value;
    const systemPrompt = PERSONAS[personaKey]?.prompt || PERSONAS.general.prompt;

    const messages = [
      { role: 'system', content: systemPrompt },
      ...activeChat.messages.map(m => ({ role: m.role, content: m.content }))
    ];

    const options = {
      temperature: parseFloat(this.settingsStore.get('temperature')),
      top_p: parseFloat(this.settingsStore.get('topP')),
      num_ctx: parseInt(this.settingsStore.get('numCtx'), 10)
    };

    let streamBuffer = '';
    let renderAnimationFrame = null;

    try {
      await this.ollama.streamChat({
        model: activeModel,
        messages: messages,
        options: options,
        onChunk: (accumulated, done) => {
          streamBuffer = accumulated;
          if (!renderAnimationFrame) {
            renderAnimationFrame = requestAnimationFrame(() => {
              assistantBubble.innerHTML = this.formatAssistantContent(streamBuffer);
              this.attachCodeBlockActions(assistantBubble);
              this.scrollToBottom();
              renderAnimationFrame = null;
            });
          }
          if (done) {
            this.chatStore.addMessage(activeChat.id, 'assistant', streamBuffer);
          }
        }
      });
    } catch (err) {
      if (err.name === 'AbortError') {
        assistantBubble.innerHTML += '<p class="text-xs text-yellow-500 italic mt-2">[Generation stopped by user]</p>';
        this.chatStore.addMessage(activeChat.id, 'assistant', streamBuffer + ' [Stopped]');
      } else {
        assistantBubble.innerHTML = `<span class="text-red-400 font-medium">Error: ${escapeHtml(err.message)}. Please check if Ollama daemon is active.</span>`;
      }
    } finally {
      this.setGeneratingState(false);
      this.scrollToBottom();
    }
  }

  // ==========================================
  // MODEL MANAGER MODAL ACTIONS
  // ==========================================
  openModelModal() {
    this.modelModal.classList.remove('hidden');
    this.renderInstalledModelsList();
  }

  closeModelModal() {
    this.modelModal.classList.add('hidden');
    this.pullProgressContainer.classList.add('hidden');
    this.pullProgressBar.style.width = '0%';
  }

  renderInstalledModelsList() {
    this.installedModelsList.innerHTML = '';
    if (this.installedModels.length === 0) {
      this.installedModelsList.innerHTML = '<div class="text-xs text-gray-500 py-2">No models found in local storage.</div>';
      return;
    }

    this.installedModels.forEach(m => {
      const row = document.createElement('div');
      row.className = 'p-3 bg-surface-850 border border-gray-800 rounded-xl flex items-center justify-between text-xs';

      const sizeGB = (m.size / (1024 * 1024 * 1024)).toFixed(2);
      const modDate = m.modified_at ? new Date(m.modified_at).toLocaleDateString() : 'N/A';

      row.innerHTML = `
        <div>
          <div class="font-bold text-gray-200 font-mono">${escapeHtml(m.name)}</div>
          <div class="text-[11px] text-gray-400">Size: ${escapeHtml(sizeGB)} GB • Updated: ${escapeHtml(modDate)}</div>
        </div>
        <button class="delete-model-btn text-xs text-red-400 hover:text-red-300 hover:bg-red-500/10 px-2.5 py-1.5 rounded-lg border border-red-500/30 transition">
          Delete
        </button>
      `;

      row.querySelector('.delete-model-btn').addEventListener('click', async () => {
        if (confirm(`Delete model ${m.name}? You can re-download or restore from Google Drive.`)) {
          try {
            await this.ollama.deleteModel(m.name);
            await this.checkOllamaHealth();
          } catch (e) {
            alert(`Delete failed: ${e.message}`);
          }
        }
      });

      this.installedModelsList.appendChild(row);
    });
  }

  async handlePullModel(modelName) {
    if (!modelName) return;

    this.pullProgressContainer.classList.remove('hidden');
    this.pullStatusText.textContent = `Starting download for ${modelName}...`;
    this.pullPercentText.textContent = '0%';
    this.pullProgressBar.style.width = '0%';

    try {
      await this.ollama.pullModel(modelName, (progress) => {
        if (progress.status) {
          this.pullStatusText.textContent = progress.status;
        }
        if (progress.total && progress.completed) {
          const percent = Math.min(100, Math.round((progress.completed / progress.total) * 100));
          this.pullPercentText.textContent = `${percent}%`;
          this.pullProgressBar.style.width = `${percent}%`;
          const completedMB = (progress.completed / (1024 * 1024)).toFixed(0);
          const totalMB = (progress.total / (1024 * 1024)).toFixed(0);
          this.pullStatusText.textContent = `${progress.status} (${completedMB} MB / ${totalMB} MB)`;
        }
      });

      this.pullStatusText.textContent = `Successfully downloaded ${modelName}!`;
      this.pullProgressBar.style.width = '100%';
      this.pullModelInput.value = '';
      await this.checkOllamaHealth();
    } catch (e) {
      this.pullStatusText.textContent = `Download error: ${e.message}`;
      this.pullStatusText.className = 'text-red-400 text-xs font-medium';
    }
  }

  // ==========================================
  // SETTINGS MODAL ACTIONS
  // ==========================================
  openSettingsModal() {
    this.applySettingsToUI();
    this.settingsModal.classList.remove('hidden');
  }

  closeSettingsModal() {
    this.settingsModal.classList.add('hidden');
  }
}

// Instantiate on DOM load
window.addEventListener('DOMContentLoaded', () => {
  window.app = new AppController();
});
