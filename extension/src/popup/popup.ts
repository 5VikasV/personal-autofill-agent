import { ProfileStore } from '../profile/profileStore';
import { FieldMatchResult } from '../matcher/types';
import { flattenProfile, unflattenProfile } from '../profile/defaultProfile';
import { MappingStore } from '../profile/mappingStore';
import { SettingsStore } from '../profile/settingsStore';
import { ALLOWED_PROFILE_KEYS } from '../matcher/semantic/profileKeyRegistry';

const profileStore = new ProfileStore();
const mappingStore = new MappingStore();
const settingsStore = new SettingsStore();
let currentMatches: FieldMatchResult[] = [];
let selectedMatchIds = new Set<string>();

document.addEventListener('DOMContentLoaded', async () => {
  setupTabs();
  setupProfileTab();
  setupSettingsTab();
  setupAutofillTab();

  // Auto-scan on popup open
  await scanActiveTab();
});

function setupTabs() {
  const autofillBtn = document.getElementById('tab-autofill-btn')!;
  const profileBtn = document.getElementById('tab-profile-btn')!;
  const autofillTab = document.getElementById('tab-autofill')!;
  const profileTab = document.getElementById('tab-profile')!;
  const settingsBtn = document.getElementById('tab-settings-btn')!;
  const settingsTab = document.getElementById('tab-settings')!;

  const activate = (button: HTMLElement, tab: HTMLElement) => {
    [autofillBtn, profileBtn, settingsBtn].forEach((item) => item.classList.remove('active'));
    [autofillTab, profileTab, settingsTab].forEach((item) => item.classList.add('hidden'));
    button.classList.add('active');
    tab.classList.remove('hidden');
  };

  autofillBtn.addEventListener('click', () => {
    activate(autofillBtn, autofillTab);
  });

  profileBtn.addEventListener('click', async () => {
    activate(profileBtn, profileTab);
    await loadProfileIntoUI();
  });
  settingsBtn.addEventListener('click', async () => { activate(settingsBtn, settingsTab); await loadSettings(); });
}

function setupAutofillTab() {
  const scanBtn = document.getElementById('scan-btn')!;
  const autofillBtn = document.getElementById('autofill-btn')!;

  scanBtn.addEventListener('click', async () => {
    await scanActiveTab();
  });

  autofillBtn.addEventListener('click', async () => {
    await executeAutofill();
  });
}

async function scanActiveTab() {
  showStatus('Scanning webpage for form fields...', 'info');

  if (typeof chrome === 'undefined' || !chrome.tabs) {
    showStatus('Web extension API not available (browser context required)', 'info');
    return;
  }

  chrome.runtime.sendMessage({ type: 'SCAN_ACTIVE_FORM' }, (response) => {
    if (chrome.runtime.lastError) {
      showStatus('Please refresh the page and try again.', 'info');
      return;
    }

    if (response && response.success) {
      currentMatches = response.matches || [];
      renderFieldList(currentMatches);
      showStatus(`Found ${response.fieldsCount} field(s). Ready for review.`, 'success');
    } else {
      showStatus(response?.error || 'Failed to scan form fields', 'info');
    }
  });
}

function renderFieldList(matches: FieldMatchResult[]) {
  const container = document.getElementById('field-list-container')!;
  const statDetected = document.getElementById('stat-detected')!;
  const statMatched = document.getElementById('stat-matched')!;
  const statUnmatched = document.getElementById('stat-unmatched')!;
  const autofillBtn = document.getElementById('autofill-btn') as HTMLButtonElement;

  container.innerHTML = '';
  selectedMatchIds.clear();

  let matchedCount = 0;
  let unmatchedCount = 0;

  matches.forEach((match) => {
    const isMatched = match.profileKey !== null && match.value !== null;
    const isPreselected = isMatched && match.confidence >= 0.9;
    if (isMatched) {
      matchedCount++;
      if (isPreselected) selectedMatchIds.add(match.fieldId);
    } else {
      unmatchedCount++;
    }

    const item = document.createElement('div');
    item.className = 'field-item';

    const badgeClass = match.matchMethod === 'exact_match' || match.matchMethod === 'exact_alias'
      ? 'badge-exact'
      : match.matchMethod === 'token_similarity' || match.matchMethod === 'semantic_match'
        ? 'badge-token'
        : 'badge-unmatched';

    const badgeLabel = match.profileKey ? `${match.matchMethod.replace('_', ' ')} (${Math.round(match.confidence * 100)}%)` : 'unmatched';
    const previewValue = match.value !== null && match.value !== undefined ? String(match.value) : '<em>Empty / Untouched</em>';

    item.innerHTML = `
      <input type="checkbox" class="field-checkbox" data-id="${match.fieldId}" ${isPreselected ? 'checked' : ''} ${!isMatched ? 'disabled' : ''} />
      <div class="field-info">
        <div class="field-header">
          <span class="field-label">${escapeHtml(match.fieldLabel)}</span>
          <span class="badge ${badgeClass}">${badgeLabel}</span>
        </div>
        <div style="font-size: 11px; color: #94a3b8;">${match.profileKey ? `Mapped to: ${match.profileKey}` : 'No profile key matched'}</div>
        <div class="field-value">${previewValue}</div>
        <select class="mapping-select" data-id="${escapeHtml(match.fieldId)}"><option value="">Change mapping…</option>${ALLOWED_PROFILE_KEYS.map((key) => `<option value="${key.key}" ${key.key === match.profileKey ? 'selected' : ''}>${key.key}</option>`).join('')}</select>
        <label class="remember-row"><input type="checkbox" class="remember-mapping" checked /> Remember correction</label>
      </div>
    `;

    const checkbox = item.querySelector<HTMLInputElement>('.field-checkbox')!;
    checkbox.addEventListener('change', () => {
      if (checkbox.checked) {
        selectedMatchIds.add(match.fieldId);
      } else {
        selectedMatchIds.delete(match.fieldId);
      }
      autofillBtn.disabled = selectedMatchIds.size === 0;
    });

    const select = item.querySelector<HTMLSelectElement>('.mapping-select')!;
    select.addEventListener('change', async () => {
      if (!select.value) return;
      const remembered = item.querySelector<HTMLInputElement>('.remember-mapping')!.checked;
      const updated = currentMatches.find((candidate) => candidate.fieldId === match.fieldId)!;
      updated.profileKey = select.value;
      updated.value = null;
      updated.confidence = 1;
      updated.matchMethod = 'learned_mapping';
      const profile = await profileStore.getProfile();
      const [category, key] = select.value.split('.');
      const categoryValues = profile[category as keyof typeof profile] as Record<string, string | number | boolean | null>;
      updated.value = categoryValues[key] ?? null;
      if (remembered) await mappingStore.save(updated.fieldLabel, select.value);
      renderFieldList(currentMatches);
    });

    container.appendChild(item);
  });

  statDetected.textContent = String(matches.length);
  statMatched.textContent = String(matchedCount);
  statUnmatched.textContent = String(unmatchedCount);

  autofillBtn.disabled = selectedMatchIds.size === 0;
}

function setupSettingsTab() {
  document.getElementById('save-settings-btn')!.addEventListener('click', async () => {
    const enabled = (document.getElementById('semantic-enabled') as HTMLInputElement).checked;
    const endpoint = (document.getElementById('semantic-endpoint') as HTMLInputElement).value.trim();
    if (enabled && !/^https?:\/\//.test(endpoint)) { showStatus('A valid http(s) endpoint is required.', 'info'); return; }
    if (enabled) {
      const url = new URL(endpoint);
      const granted = await chrome.permissions.request({ origins: [`${url.protocol}//${url.host}/*`] });
      if (!granted) { showStatus('Permission was not granted for the semantic endpoint.', 'info'); return; }
    }
    await settingsStore.save({ semanticEnabled: enabled, semanticEndpoint: endpoint });
    showStatus('Settings saved. Semantic matching remains opt-in.', 'success');
  });
}

async function loadSettings() {
  const settings = await settingsStore.get();
  (document.getElementById('semantic-enabled') as HTMLInputElement).checked = settings.semanticEnabled;
  (document.getElementById('semantic-endpoint') as HTMLInputElement).value = settings.semanticEndpoint;
}

async function executeAutofill() {
  if (selectedMatchIds.size === 0) return;

  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (!tab || !tab.id) return;

  const approvedMatches = currentMatches.filter((m) => selectedMatchIds.has(m.fieldId));

  chrome.tabs.sendMessage(tab.id, { type: 'FILL_FORM', approvedMatches }, (response) => {
    if (response && response.success && response.report) {
      const { filledCount, skippedCount } = response.report;
      showStatus(`Successfully filled ${filledCount} field(s). (${skippedCount} skipped/untouched)`, 'success');
    } else {
      showStatus(response?.error || 'Error executing autofill', 'info');
    }
  });
}

function setupProfileTab() {
  const saveBtn = document.getElementById('save-profile-btn')!;
  const resetBtn = document.getElementById('reset-profile-btn')!;
  const exportBtn = document.getElementById('export-profile-btn')!;
  const importInput = document.getElementById('import-profile-input') as HTMLInputElement;

  saveBtn.addEventListener('click', async () => {
    const inputs = Array.from(document.querySelectorAll<HTMLInputElement>('.input-field[data-key]'));
    const flattened: Record<string, string | number> = {};

    inputs.forEach((input) => {
      const key = input.getAttribute('data-key')!;
      const val = input.value.trim();
      const numVal = Number(val);
      flattened[key] = !isNaN(numVal) && val !== '' ? numVal : val;
    });

    const updatedProfile = unflattenProfile(flattened);
    await profileStore.saveProfile(updatedProfile);
    showStatus('Profile updated successfully!', 'success');
  });

  resetBtn.addEventListener('click', async () => {
    await profileStore.resetToDefault();
    await loadProfileIntoUI();
    showStatus('Profile cleared.', 'info');
  });

  exportBtn.addEventListener('click', async () => {
    const profile = await profileStore.getProfile();
    const url = URL.createObjectURL(new Blob([JSON.stringify(profile, null, 2)], { type: 'application/json' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = 'personal-autofill-profile.json';
    link.click();
    URL.revokeObjectURL(url);
  });

  importInput.addEventListener('change', async () => {
    const file = importInput.files?.[0];
    if (!file) return;
    try {
      const parsed = JSON.parse(await file.text()) as unknown;
      if (!isProfileShape(parsed)) throw new Error('Profile must contain the supported profile categories.');
      await profileStore.saveProfile(parsed);
      await loadProfileIntoUI();
      showStatus('Profile imported successfully.', 'success');
    } catch (error) {
      showStatus(error instanceof Error ? error.message : 'Could not import profile.', 'info');
    } finally {
      importInput.value = '';
    }
  });
}

function isProfileShape(value: unknown): value is import('../../../shared/schemas/profile').PersonalProfile {
  if (!value || typeof value !== 'object') return false;
  const candidate = value as Record<string, unknown>;
  return ['personal', 'contact', 'address', 'education', 'social', 'work'].every((category) => candidate[category] && typeof candidate[category] === 'object');
}

async function loadProfileIntoUI() {
  const container = document.getElementById('profile-fields-container')!;
  const profile = await profileStore.getProfile();
  const flattened = flattenProfile(profile);

  container.innerHTML = '';

  for (const [dotKey, value] of Object.entries(flattened)) {
    const row = document.createElement('div');
    row.className = 'input-row';
    row.innerHTML = `
      <label class="input-label">${dotKey}</label>
      <input type="text" class="input-field" data-key="${dotKey}" value="${escapeHtml(value !== null && value !== undefined ? String(value) : '')}" />
    `;
    container.appendChild(row);
  }
}

function showStatus(msg: string, type: 'info' | 'success') {
  const statusEl = document.getElementById('status-message')!;
  statusEl.className = `status-banner status-${type}`;
  statusEl.innerHTML = `<span>${escapeHtml(msg)}</span>`;
  statusEl.classList.remove('hidden');
}

function escapeHtml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}
