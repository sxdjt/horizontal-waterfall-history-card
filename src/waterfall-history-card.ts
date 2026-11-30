/* Last modified: 25-Nov-2026 */
import { LitElement, html, css, PropertyValues } from 'lit';
import { property, state } from 'lit/decorators.js';
import { HomeAssistant, LovelaceCardEditor } from 'custom-card-helpers';
import {
  WaterfallHistoryCardConfig,
  EntityConfig,
  ThresholdConfig,
  ProcessedHistoryData
} from './types';
import {
  UNKNOWN_STATE,
  UNAVAILABLE_STATE,
  DEFAULT_THRESHOLDS_NUMERIC,
  DEFAULT_THRESHOLDS_BOOLEAN,
  DEFAULT_DOMAIN_ICONS,
  DEFAULT_HVAC_ACTION_COLORS,
  TRANSLATIONS,
  DEFAULTS
} from './constants';

// Injected by rollup (see `intro` in rollup.config.js) from the version in
// package.json, so the console banner cannot drift out of date the way a
// hardcoded string does.
declare const CARD_VERSION: string;

export class WaterfallHistoryCard extends LitElement {
  @property({ attribute: false }) public hass!: HomeAssistant;
  @state() private config!: WaterfallHistoryCardConfig;
  @state() private processedHistories: ProcessedHistoryData = {};

  private _lastHistoryFetch: Record<string, number> = {};
  // Newest fetch started per cache key; an answer from an older one is dropped (updateCard)
  private _fetchSeq = 0;
  private _latestFetch: Record<string, number> = {};
  private _historyRefreshInterval = 15 * 60 * 1000; // 15 minutes by default
  private _cardModApplied = false;
  private language = 'en';
  private translations = TRANSLATIONS;

  static styles = css`
    :host {
      padding: 16px;
      background: var(--ha-card-background, var(--card-background-color, #fff));
      box-shadow: var(--ha-card-box-shadow, none);
      box-sizing: border-box;
      border-radius: var(--ha-card-border-radius, 12px);
      border-width: var(--ha-card-border-width, 1px);
      border-style: solid;
      border-color: var(--ha-card-border-color, var(--divider-color, #e0e0e0));
      color: var(--primary-text-color);
      display: block;
      height: 100%;
      position: relative;
      /* Rows set in a sections view's Layout tab fix the slot height, and the card
         fills it (height: 100%). When the entities need more room than that, they are
         cut off at the card's edge instead of drawing over the card below (guide D7
         rows sweep, 2026-11-30). Without set rows the card is as tall as its entities,
         so nothing is cut. Cell tooltips are native title attributes: never clipped */
      overflow: hidden;
    }

    .card-header {
      font-size: var(--waterfall-header-font-size, var(--header-font-size, 11px));
      font-weight: var(--waterfall-header-font-weight, 600);
      letter-spacing: var(--waterfall-header-letter-spacing, 0.10em);
      text-transform: var(--waterfall-header-text-transform, uppercase);
      padding-bottom: 10px;
      margin-bottom: 2px;
      color: var(--waterfall-header-color, var(--secondary-text-color, #727272));
      display: flex;
      justify-content: space-between;
      align-items: center;
    }

    .entity-container {
      margin-bottom: 12px;
      cursor: pointer;
    }

    .entity-container:last-child {
      margin-bottom: 0;
    }

    .entity-container + .entity-container {
      padding-top: 10px;
    }

    .entity-header {
      display: flex;
      align-items: center;
      gap: 8px;
      margin-bottom: 6px;
    }

    .entity-icon {
      --mdc-icon-size: 18px;
      width: 18px;
      height: 18px;
      flex-shrink: 0;
      display: flex;
      align-items: center;
      opacity: 0.45;
    }

    .entity-name {
      font-size: var(--waterfall-entity-name-font-size, var(--entity-name-font-size, 11px));
      font-weight: var(--waterfall-entity-name-font-weight, 500);
      letter-spacing: var(--waterfall-entity-name-letter-spacing, 0.07em);
      text-transform: var(--waterfall-entity-name-text-transform, uppercase);
      color: var(--waterfall-entity-name-color, var(--primary-text-color));
    }

    /* The name is a native button so keyboard users can open more-info (the whole
       row stays clickable for the mouse; the button's click bubbles to the row) */
    button.entity-name {
      background: none;
      border: 0;
      padding: 0;
      margin: 0;
      font-family: inherit;
      line-height: inherit;
      text-align: left;
      cursor: pointer;
    }

    .current-value {
      margin-left: auto;
      font-size: var(--waterfall-value-font-size, var(--waterfall-entity-name-font-size, var(--entity-name-font-size, 11px)));
      font-weight: var(--waterfall-value-font-weight, var(--waterfall-entity-name-font-weight, 500));
      letter-spacing: var(--waterfall-value-letter-spacing, var(--waterfall-entity-name-letter-spacing, 0.07em));
      text-transform: var(--waterfall-value-text-transform, var(--waterfall-entity-name-text-transform, uppercase));
      color: var(--waterfall-value-color, var(--waterfall-entity-name-color, var(--primary-text-color)));
      font-variant-numeric: tabular-nums lining-nums;
      font-feature-settings: 'tnum' 1;
    }

    .waterfall-container {
      position: relative;
      height: var(--waterfall-height, 60px);
      border-radius: 3px;
      overflow: hidden;
      display: flex;
      gap: var(--waterfall-cell-gap, 1px);
      background: var(--divider-color, rgba(0,0,0,0.35));
    }

    .bar-segment {
      flex: 1;
      height: 100%;
      transition: filter 0.15s ease;
    }

    .bar-segment:hover {
      filter: brightness(1.18);
    }

    .labels {
      display: flex;
      justify-content: space-between;
      font-size: var(--waterfall-labels-font-size, 9.5px);
      letter-spacing: var(--waterfall-labels-letter-spacing, 0.04em);
      color: var(--waterfall-labels-color, var(--primary-text-color));
      margin-top: var(--labels-margin-top, 5px);
    }

    .min-max-label {
      display: block;
      width: 100%;
      font-size: var(--waterfall-min-max-font-size, 10px);
      letter-spacing: var(--waterfall-min-max-letter-spacing, 0.03em);
      color: var(--waterfall-min-max-color, var(--primary-text-color));
      text-align: center;
    }

    /* Text stays primary color for 4.5:1 (--error-color is 4.3:1 on white);
       red only on the bar and icon, which need 3:1 */
    .error {
      display: flex;
      align-items: flex-start;
      gap: 6px;
      color: var(--primary-text-color);
      padding: 4px 8px;
      border-left: 3px solid var(--error-color, #db4437);
    }

    .error ha-icon {
      flex: 0 0 auto;
      color: var(--error-color, #db4437);
      --mdc-icon-size: 16px;
    }

    /* Compact mode overrides */
    :host(.compact) .card-header {
      font-size: var(--waterfall-header-font-size, 10px);
    }

    :host(.compact) .entity-name {
      font-size: var(--waterfall-entity-name-font-size, 10px);
    }

    :host(.compact) .labels {
      margin-top: 2px;
    }

    :host(.compact) .entity-container {
      margin-bottom: 6px;
    }

    :host(.compact) .entity-container + .entity-container {
      padding-top: 5px;
    }

    /* Inline layout styles */
    .entity-inline-container {
      display: flex;
      align-items: center;
      gap: 12px;
      margin-bottom: 12px;
    }

    .entity-inline-container + .entity-inline-container {
      padding-top: 10px;
    }

    .entity-inline-container .entity-inline-name {
      display: flex;
      align-items: center;
      gap: 10px;
      flex-shrink: 0;
    }

    .entity-inline-container .entity-icon {
      --mdc-icon-size: 18px;
      width: 18px;
      height: 18px;
      flex-shrink: 0;
      display: flex;
      align-items: center;
    }

    .entity-inline-container .entity-name {
      font-size: var(--waterfall-entity-name-font-size, var(--entity-name-font-size, 11px));
      font-weight: var(--waterfall-entity-name-font-weight, 500);
      white-space: nowrap;
      line-height: var(--waterfall-height, 60px);
    }

    .entity-inline-container .entity-inline-graph {
      flex: 1;
      min-width: 0;
    }

    .entity-inline-container .waterfall-container {
      margin-bottom: 0;
    }

    .entity-inline-container .labels {
      display: none;
    }

    .entity-inline-container .entity-inline-value {
      flex-shrink: 0;
      text-align: right;
      font-size: var(--waterfall-value-font-size, var(--waterfall-entity-name-font-size, var(--entity-name-font-size, 11px)));
      font-weight: var(--waterfall-value-font-weight, var(--waterfall-entity-name-font-weight, 500));
      letter-spacing: var(--waterfall-value-letter-spacing, var(--waterfall-entity-name-letter-spacing, 0.07em));
      text-transform: var(--waterfall-value-text-transform, var(--waterfall-entity-name-text-transform, uppercase));
      color: var(--waterfall-value-color, var(--waterfall-entity-name-color, var(--primary-text-color)));
      font-variant-numeric: tabular-nums lining-nums;
      font-feature-settings: 'tnum' 1;
      white-space: nowrap;
      line-height: var(--waterfall-height, 60px);
    }

    /* Compact mode for inline layout */
    :host(.compact) .entity-inline-container {
      margin-bottom: 6px;
    }

    :host(.compact) .entity-inline-container + .entity-inline-container {
      padding-top: 5px;
    }

    :host(.compact) .entity-inline-container .entity-icon {
      width: 12px;
      height: 12px;
    }

    :host(.compact) .entity-inline-container .entity-name {
      font-size: var(--waterfall-entity-name-font-size, 10px);
    }

  `;

  constructor() {
    super();
    this.config = {} as WaterfallHistoryCardConfig;
    this.processedHistories = {};
  }

  // Enable visual configuration editor
  public static async getConfigElement(): Promise<LovelaceCardEditor> {
    await import('./editor');
    return document.createElement('waterfall-history-card-editor') as LovelaceCardEditor;
  }

  // Provide default stub configuration for the card picker preview.
  // HA passes the hass object so we can pick a real entity to display.
  public static getStubConfig(hass?: any): Partial<WaterfallHistoryCardConfig> {
    const sensorEntity = hass
      ? Object.keys(hass.states).find((entityId) => entityId.startsWith('sensor.'))
      : undefined;

    return {
      title: 'History',
      hours: 24,
      entities: sensorEntity ? [sensorEntity] : [],
    };
  }

  setConfig(config: WaterfallHistoryCardConfig): void {
    // HA calls setConfig again on the live card when an edit is saved; remember each
    // entity's time window so history fetched for another window can be dropped below
    const previousWindows = this.hass ? this.historyWindows() : undefined;

    // Use empty array as fallback - auto-entities calls setConfig without entities on first render
    const entities = Array.isArray(config.entities) ? config.entities : [];

    const globalConfig: Partial<WaterfallHistoryCardConfig> = {
      // Missing or null keeps the default; an explicit '' hides the header.
      title: config.title ?? 'History',
      hours: config.hours || DEFAULTS.hours,
      intervals: config.intervals || DEFAULTS.intervals,
      start_offset: config.start_offset ?? DEFAULTS.start_offset,
      height: config.height || DEFAULTS.height,
      thresholds: config.thresholds ?? undefined,
      gradient: config.gradient || DEFAULTS.gradient,
      show_title: config.show_title !== false,
      show_current: config.show_current !== false,
      show_labels: config.show_labels !== false,
      label_count: typeof config.label_count === 'number' ? config.label_count : DEFAULTS.label_count,
      label_format: config.label_format || DEFAULTS.label_format,
      show_min_max: config.show_min_max || DEFAULTS.show_min_max,
      show_icons: config.show_icons !== false,
      unit: config.unit ?? undefined,
      icon: config.icon ?? undefined,
      compact: config.compact || DEFAULTS.compact,
      inline_layout: config.inline_layout || DEFAULTS.inline_layout,
      default_value: config.default_value ?? null,
      digits: typeof config.digits === 'number' ? config.digits : DEFAULTS.digits,
      card_mod: config.card_mod || {},
      binary_colors: config.binary_colors ?? undefined,
      state_colors: config.state_colors ?? undefined,
      attribute: config.attribute ?? undefined,
      color_on: config.color_on ?? undefined,
      color_off: config.color_off ?? undefined,
      state_on: config.state_on || DEFAULTS.state_on,
      state_off: config.state_off || DEFAULTS.state_off,
      color_unknown: config.color_unknown || DEFAULTS.color_unknown,
      color_unavailable: config.color_unavailable || DEFAULTS.color_unavailable,
      state_unknown: config.state_unknown || DEFAULTS.state_unknown,
      state_unavailable: config.state_unavailable || DEFAULTS.state_unavailable,
      interval_value: config.interval_value || DEFAULTS.interval_value,
      cell_gap: config.cell_gap ?? DEFAULTS.cell_gap,
    };

    this.config = {
      type: 'custom:waterfall-history-card',
      ...globalConfig,
      entities: entities.map(entityConfig => {
        if (typeof entityConfig === 'string') {
          return { entity: entityConfig };
        }
        return entityConfig;
      }),
    } as WaterfallHistoryCardConfig;

    // Apply compact class to host
    if (this.config.compact) {
      this.classList.add('compact');
    } else {
      this.classList.remove('compact');
    }

    // Set CSS custom properties for dynamic values
    this.style.setProperty('--header-font-size', this.config.compact ? '10px' : '11px');
    this.style.setProperty('--entity-name-font-size', this.config.compact ? '10px' : '11px');
    this.style.setProperty('--waterfall-height', `${this.config.height}px`);
    this.style.setProperty('--labels-margin-top', this.config.compact ? '2px' : '5px');
    this.style.setProperty('--waterfall-cell-gap', `${this.config.cell_gap}px`);

    if (previousWindows) {
      // Refetch everything (updated() starts it): a new entity would otherwise wait for
      // a tracked state change, and the refresh timer would keep old buckets for hours.
      this._lastHistoryFetch = {};
      // History bucketed for another hours/intervals no longer fits; a refetch that
      // comes back empty (a stable sensor) would keep it, so drop it now
      const windows = this.historyWindows();
      const kept: ProcessedHistoryData = {};
      for (const [key, data] of Object.entries(this.processedHistories)) {
        if (windows[key] !== undefined && windows[key] === previousWindows[key]) kept[key] = data;
      }
      this.processedHistories = kept;
    }
  }

  // Each entity's history window ("hours/intervals"), by cache key
  private historyWindows(): Record<string, string> {
    const windows: Record<string, string> = {};
    for (const entityConfig of this.config.entities) {
      const hours = typeof entityConfig !== 'string' ? (entityConfig.hours ?? this.config.hours) : this.config.hours;
      const intervals = typeof entityConfig !== 'string' ? (entityConfig.intervals ?? this.config.intervals) : this.config.intervals;
      windows[this.cacheKeyFor(entityConfig)] = `${hours}/${intervals}`;
    }
    return windows;
  }

  shouldUpdate(changedProps: PropertyValues): boolean {
    if (!this.config || !this.hass) {
      return false;
    }

    // Always update if config changed
    if (changedProps.has('config')) {
      return true;
    }

    // Check if any of our tracked entities changed
    if (changedProps.has('hass')) {
      const oldHass = changedProps.get('hass') as HomeAssistant | undefined;
      if (!oldHass) {
        return true; // First render
      }

      // Check if any tracked entity state changed
      return this._entitiesChanged(oldHass, this.hass);
    }

    // Update if processed histories changed
    if (changedProps.has('processedHistories')) {
      return true;
    }

    return true;
  }

  private _entitiesChanged(oldHass: HomeAssistant, newHass: HomeAssistant): boolean {
    if (!oldHass || !newHass) return true;

    return this.config.entities.some(entityConfig => {
      const entityId = typeof entityConfig === 'string' ? entityConfig : entityConfig.entity;
      return oldHass.states[entityId] !== newHass.states[entityId];
    });
  }

  updated(changedProps: PropertyValues): void {
    if (changedProps.has('hass')) {
      const oldHass = changedProps.get('hass') as HomeAssistant | undefined;

      // Update language if changed
      if (this.hass?.language) {
        this.language = this.hass.language.split('-')[0];
      }

      // Fetch history on first render or when entities need updates
      if (!oldHass) {
        this.updateCard();
      } else {
        if (this._entitiesChanged(oldHass, this.hass)) {
          // Only update current values, not full history fetch
          this.requestUpdate();
        }
        // Check if we need to refresh history data. Not on the first render: the
        // fetch above has not answered yet, so this would send every request twice
        this._checkHistoryRefresh();
      }
    } else if (changedProps.has('config')) {
      // A saved edit (setConfig on the live card cleared the fetch times)
      this.updateCard();
    }

    this._syncInlineColumnWidths();

    // Apply card-mod once
    if (!this._cardModApplied && this.config?.card_mod) {
      customElements.whenDefined("card-mod").then(() => {
        const cardMod = customElements.get("card-mod") as any;
        if (cardMod?.applyToElement) {
          cardMod.applyToElement(this, "card", this.config.card_mod);
          this._cardModApplied = true;
        }
      }).catch(() => {
        // card-mod not available, ignore
      });
    }
  }

  private _syncInlineColumnWidths(): void {
    requestAnimationFrame(() => {
      this._syncColumnWidth('.entity-inline-name');
      this._syncColumnWidth('.entity-inline-value');
    });
  }

  private _syncColumnWidth(selector: string): void {
    const els = this.shadowRoot?.querySelectorAll<HTMLElement>(selector);
    if (!els?.length) return;
    els.forEach(el => { el.style.width = 'auto'; });
    let maxWidth = 0;
    els.forEach(el => { maxWidth = Math.max(maxWidth, el.offsetWidth); });
    if (maxWidth > 0) {
      els.forEach(el => { el.style.width = `${maxWidth}px`; });
    }
  }

  private _checkHistoryRefresh(): void {
    if (!this.hass || !this.config) return;

    const now = Date.now();
    const entitiesToUpdate = this.config.entities.filter(entityConfig => {
      const cacheKey = this.cacheKeyFor(entityConfig);
      const hours = typeof entityConfig !== 'string' ? (entityConfig.hours ?? this.config.hours) : this.config.hours;
      const intervals = typeof entityConfig !== 'string' ? (entityConfig.intervals ?? this.config.intervals) : this.config.intervals;
      const startOffset = typeof entityConfig !== 'string' ? (entityConfig.start_offset ?? this.config.start_offset ?? 0) : (this.config.start_offset ?? 0);

      // For offset data (historical), use longer refresh interval since it doesn't change as frequently
      const baseRefreshInterval = ((hours! / intervals!) * 60 * 60 * 1000) / 2;
      const refreshInterval = startOffset && startOffset > 0 ? baseRefreshInterval * 4 : baseRefreshInterval;

      return !this._lastHistoryFetch[cacheKey] || (now - this._lastHistoryFetch[cacheKey] > refreshInterval);
    });

    if (entitiesToUpdate.length > 0) {
      this.updateCard();
    }
  }

  private async updateCard(): Promise<void> {
    if (!this.hass || !this.config) return;

    const now = Date.now();

    const entitiesToUpdate = this.config.entities.filter(entityConfig => {
      const hours = typeof entityConfig !== 'string' ? (entityConfig.hours ?? this.config.hours) : this.config.hours;
      const intervals = typeof entityConfig !== 'string' ? (entityConfig.intervals ?? this.config.intervals) : this.config.intervals;
      const startOffset = typeof entityConfig !== 'string' ? (entityConfig.start_offset ?? this.config.start_offset ?? 0) : (this.config.start_offset ?? 0);

      // Use the shared composite key so the key format lives in one place;
      // it separates entries for the same entity with different
      // attributes/offsets.
      const cacheKey = this.cacheKeyFor(entityConfig);

      const baseRefreshInterval = ((hours! / intervals!) * 60 * 60 * 1000) / 2;
      const refreshInterval = startOffset && startOffset > 0 ? baseRefreshInterval * 4 : baseRefreshInterval;

      return !this._lastHistoryFetch[cacheKey] || (now - this._lastHistoryFetch[cacheKey] > refreshInterval);
    });

    if (entitiesToUpdate.length === 0) {
      return;
    }

    // A refresh, a saved edit and the first render can each start a fetch while another
    // is out; only the newest per entity may write its history
    const seq = ++this._fetchSeq;
    const historyPromises = entitiesToUpdate.map(async (entityConfig) => {
      const entityObj = typeof entityConfig === 'string' ? { entity: entityConfig } : entityConfig;
      const entityId = entityObj.entity;
      const attribute = this.getTrackedAttribute(entityObj);

      // Use the shared composite key (see cacheKeyFor).
      const cacheKey = this.cacheKeyFor(entityObj);
      this._latestFetch[cacheKey] = seq;

      // Calculate time window with offset
      // endTime is now shifted back by start_offset hours
      const hours = entityObj.hours ?? this.config.hours!;
      const startOffset = entityObj.start_offset ?? this.config.start_offset ?? 0;
      const endTime = new Date(Date.now() - startOffset * 60 * 60 * 1000);
      const startTime = new Date(endTime.getTime() - hours * 60 * 60 * 1000);

      try {
        // In attribute mode the API must return attribute-only updates, which
        // requires explicitly disabling the significant-change filter: the
        // endpoint defaults it to ON when the parameter is absent (it is only
        // off when sent as 0), and the recorder query then keeps only rows
        // where last_changed == last_updated - excluding attribute-only
        // updates for every domain outside HA's SIGNIFICANT_DOMAINS allowlist
        // (climate, thermostat, ...). no_attributes and minimal_response are
        // presence-based flags, so they are simply omitted. State-mode keeps
        // the original compact URL.
        const url = attribute
          ? `history/period/${startTime.toISOString()}?filter_entity_id=${entityId}&end_time=${endTime.toISOString()}&significant_changes_only=0`
          : `history/period/${startTime.toISOString()}?filter_entity_id=${entityId}&end_time=${endTime.toISOString()}&significant_changes_only=1&minimal_response&no_attributes`;
        const history = await this.hass!.callApi('GET', url);
        this._lastHistoryFetch[cacheKey] = now;
        return { entityId, history: (history as any[])[0], entityConfig: entityObj, startOffset, cacheKey, attribute };
      } catch (error) {
        console.error(`Error fetching history for ${entityId}:`, error);
        return { entityId, history: null, entityConfig: entityObj, startOffset, cacheKey, attribute };
      }
    });

    const results = await Promise.all(historyPromises);

    // Prune cache entries no longer referenced by the config. The key embeds
    // entity, attribute and offset, so editing any of those (e.g. re-typing
    // the attribute in the editor) strands the old entries; each holds one
    // bucket per interval, so the dead weight grows with every edit.
    const liveKeys = new Set(this.config.entities.map(e => this.cacheKeyFor(e)));

    const processedHistories: ProcessedHistoryData = { ...this.processedHistories };
    Object.keys(processedHistories).forEach(key => {
      if (!liveKeys.has(key)) delete processedHistories[key];
    });
    Object.keys(this._lastHistoryFetch).forEach(key => {
      if (!liveKeys.has(key)) delete this._lastHistoryFetch[key];
    });
    results.forEach(({ entityId, history, entityConfig, startOffset, cacheKey, attribute }) => {
      if (this._latestFetch[cacheKey] !== seq) return;
      const intervals = entityConfig.intervals ?? this.config.intervals!;
      const hours = entityConfig.hours ?? this.config.hours!;
      const timeStep = (hours * 60 * 60 * 1000) / intervals;
      const previousStateIndex = processedHistories[cacheKey]?.stateIndex;

      if (history && history.length > 0) {
        // API returned data - process normally (no behavior change)
        processedHistories[cacheKey] = {
          data: this.processHistoryData(history, intervals, timeStep, entityConfig, startOffset),
          minValue: 0,
          maxValue: 100,
          // Whether stored integers are state_colors indices (see
          // ProcessedHistoryData). Sampled from the current tracked value:
          // a string maps by name (index mode), a number/boolean is a
          // reading. While the entity is down (no current value), keep the
          // previous classification; state mode defaults to index mode.
          stateIndex: this.currentValueIsStateIndex(entityConfig, previousStateIndex)
        };
      } else if (!processedHistories[cacheKey]) {
        // No API data and no cached data (first load for a stable entity).
        // Backfill all buckets with the entity's current tracked value so
        // stable sensors show a solid bar rather than a blank chart.
        const currentRaw = attribute
          ? this.readTrackedValue(this.hass?.states[entityId], entityConfig)
          : this.hass?.states[entityId]?.state;
        // With no current value either, use default_value (if set): its
        // original purpose was a value for when history is empty.
        const currentValue = ((currentRaw !== undefined && currentRaw !== null)
          ? this.parseState(currentRaw, entityConfig) : null)
          ?? entityConfig.default_value ?? this.config.default_value ?? null;
        const endTime = Date.now() - (startOffset * 60 * 60 * 1000);
        const startTime = endTime - (hours * 60 * 60 * 1000);
        processedHistories[cacheKey] = {
          data: Array.from({ length: intervals }, (_, i) => ({
            time: new Date(startTime + i * timeStep),
            value: currentValue
          })),
          minValue: 0,
          maxValue: 100,
          stateIndex: this.currentValueIsStateIndex(entityConfig, previousStateIndex)
        };
      }
      // If history is empty AND cached data exists, do nothing - preserve the cache.
      // This protects brief events (interval_value: max/min) from being erased by
      // a refresh that returns empty due to HA API changes (e.g. HA 2026.4).
    });
    this.processedHistories = processedHistories;
  }

  private processHistoryData(
    historyData: any[],
    intervals: number,
    timeStep: number,
    entityConfig: EntityConfig,
    startOffset: number = 0
  ): Array<{time: Date; value: number | null}> {
    const processed: (number | null)[] = new Array(intervals).fill(null);
    const hours = entityConfig.hours ?? this.config.hours!;
    const intervalValue = entityConfig.interval_value ?? this.config.interval_value ?? DEFAULTS.interval_value;

    // Calculate start time with offset - endTime is (now - offset), startTime is (endTime - hours)
    const endTime = Date.now() - (startOffset * 60 * 60 * 1000);
    const startTime = endTime - (hours * 60 * 60 * 1000);

    // When using min or max mode, track the extreme real value per bucket separately.
    // Special sentinel values (unknown/unavailable) are excluded from min/max comparison.
    const bucketExtreme: (number | null)[] | null =
      (intervalValue === 'min' || intervalValue === 'max')
        ? new Array(intervals).fill(null)
        : null;

    // Track initial state: when the API returns a point with last_changed before startTime,
    // it represents the state that was active at startTime (but hasn't changed since before
    // our time window). We need to capture this to fill bucket 0.
    let initialState: number | null = null;
    let bucket0ExplicitlySet = false;

    // In attribute mode, use last_updated: attribute-only changes leave
    // last_changed at the last real state change, which would place every
    // attribute update in the bucket of that old state change.
    const timeKey: 'last_changed' | 'last_updated' =
      this.getTrackedAttribute(entityConfig) ? 'last_updated' : 'last_changed';

    if (historyData) {
      historyData.forEach(point => {
        const pointTime = new Date(point[timeKey] || point.last_changed || point.last_updated).getTime();
        const timeDiff = pointTime - startTime;
        if (timeDiff < 0) {
          // This point's last_changed is before our window, but it represents
          // the state that was active at startTime. Capture it as initial state.
          initialState = this.parseState(this.readTrackedValue(point, entityConfig), entityConfig);
        } else {
          const bucketIndex = Math.floor(timeDiff / timeStep);
          if (bucketIndex >= 0 && bucketIndex < intervals) {
            const value = this.parseState(this.readTrackedValue(point, entityConfig), entityConfig);

            // Always track the last value (needed for special state handling)
            processed[bucketIndex] = value;
            if (bucketIndex === 0) {
              bucket0ExplicitlySet = true;
            }

            // Track extreme (min/max) for real numeric values only
            if (bucketExtreme !== null && value !== null &&
                value !== UNKNOWN_STATE && value !== UNAVAILABLE_STATE) {
              if (bucketExtreme[bucketIndex] === null) {
                bucketExtreme[bucketIndex] = value;
              } else if (intervalValue === 'min' && value < bucketExtreme[bucketIndex]!) {
                bucketExtreme[bucketIndex] = value;
              } else if (intervalValue === 'max' && value > bucketExtreme[bucketIndex]!) {
                bucketExtreme[bucketIndex] = value;
              }
            }
          }
        }
      });
    }

    // For min/max mode: include initialState in bucket 0's extreme comparison.
    // The pre-window state was active from the start of the window until the first change
    // in bucket 0, so it must be considered as a candidate extreme for that bucket.
    if (bucketExtreme !== null && initialState !== null &&
        initialState !== UNKNOWN_STATE && initialState !== UNAVAILABLE_STATE) {
      if (bucketExtreme[0] === null) {
        bucketExtreme[0] = initialState;
      } else if (intervalValue === 'min' && initialState < bucketExtreme[0]!) {
        bucketExtreme[0] = initialState;
      } else if (intervalValue === 'max' && initialState > bucketExtreme[0]!) {
        bucketExtreme[0] = initialState;
      }
    }

    // In min/max mode capture a copy of last raw values before overwriting with extremes.
    // This is used for fill operations so empty buckets get the carry-over state (the value
    // that was actually active during the gap), not an adjacent bucket's extreme.
    const fillValues: (number | null)[] | null = bucketExtreme !== null ? [...processed] : null;

    // Merge extreme values into processed array.
    // Where a real extreme exists, it replaces the last value for that bucket.
    // Buckets that only had special states (unknown/unavailable) are left as-is.
    if (bucketExtreme !== null) {
      for (let i = 0; i < intervals; i++) {
        if (bucketExtreme[i] !== null) {
          processed[i] = bucketExtreme[i];
        }
      }
    }

    // Apply initial state to bucket 0 if it wasn't set by a state change within the window
    if (initialState !== null && !bucket0ExplicitlySet) {
      processed[0] = initialState;
      if (fillValues !== null) fillValues[0] = initialState;
    }

    // Forward fill - Propagate all states (including unavailable/unknown) until next actual state change.
    // In min/max mode, fill from the raw last-value array so empty buckets get the carry-over
    // state rather than an adjacent bucket's extreme.
    const fwd = fillValues ?? processed;
    for (let i = 1; i < processed.length; i++) {
      if (fwd[i] === null && fwd[i - 1] !== null) fwd[i] = fwd[i - 1];
      if (processed[i] === null && fwd[i - 1] !== null) processed[i] = fwd[i - 1];
    }
    // NOTE: No backward fill (removed for issue #81). After forward fill, the only
    // remaining null buckets are leading ones - time before the entity's first
    // recorded state (entity did not exist yet, or the recorder purged the data).
    // The HA history API already returns the state active at the window start
    // (include_start_time_state), which initialState/bucket 0 handling covers, so
    // backward fill could only ever fabricate values for periods with no data.
    // Leading nulls render as transparent "no data" segments, unless
    // default_value is set.
    //
    // default_value (PR #34: "value to use if no data is available for a
    // segment") fills only these no-data buckets. It used to pre-fill every
    // bucket, which blocked forward fill: buckets after a state change kept
    // the default instead of carrying the state forward.
    const defaultValue = entityConfig.default_value ?? this.config.default_value;
    if (defaultValue !== null && defaultValue !== undefined) {
      for (let i = 0; i < processed.length; i++) {
        if (processed[i] === null) processed[i] = defaultValue;
      }
    }

    return processed.map((value, index) => ({
      time: new Date(startTime + index * timeStep),
      value
    }));
  }

  private getMinMax(data: (number | null)[]): [number, number] {
    let min = Infinity;
    let max = -Infinity;
    data.forEach(d => {
      // Skip null and special sentinel values (unavailable/unknown)
      if (d === null || d === UNKNOWN_STATE || d === UNAVAILABLE_STATE) return;
      if (d > max) max = d;
      if (d < min) min = d;
    });

    // Handle edge case where all values are null/unknown/unavailable
    if (min === Infinity || max === -Infinity) {
      return [0, 0];
    }

    return [min, max];
  }

  // Returns the state_colors map for an entity, checking per-entity then global config.
  // When neither is set and the entity tracks hvac_action, falls back to
  // DEFAULT_HVAC_ACTION_COLORS; without a map every hvac_action value would
  // parse as no data and the bar would render blank.
  private getStateColors(entityConfig?: EntityConfig): Record<string, string> | undefined {
    const configured = entityConfig?.state_colors ?? this.config?.state_colors;
    if (configured) return configured;
    if (this.getTrackedAttribute(entityConfig) === 'hvac_action') return DEFAULT_HVAC_ACTION_COLORS;
    return undefined;
  }

  // Returns the attribute to track for an entity, checking per-entity then
  // global config. Named to avoid colliding with LitElement.getAttribute (the
  // DOM API).
  //
  // Opt-out: a per-entity `attribute: state` (case-insensitive) tracks the
  // entity's state instead of the card-level attribute - without it there
  // would be no way to opt an entity out from the visual editor, since
  // clearing the field stores undefined, which inherits the card-level value.
  // Empty and whitespace-only values resolve the same way. A card-level
  // `attribute: state` is likewise treated as "track the state".
  private getTrackedAttribute(entityConfig?: EntityConfig): string | undefined {
    const resolve = (attr: string | undefined): string | undefined => {
      if (attr === undefined || attr === null) return undefined;
      // YAML parses unquoted on/off/yes/no as booleans and bare numbers as
      // numbers, so coerce instead of trusting the declared string type -
      // attr.trim() on a non-string would throw and break the whole card.
      const normalized = String(attr).trim();
      if (normalized === '' || normalized.toLowerCase() === 'state') return undefined;
      return normalized;
    };
    if (entityConfig && entityConfig.attribute !== undefined && entityConfig.attribute !== null) {
      return resolve(entityConfig.attribute);
    }
    return resolve(this.config?.attribute);
  }

  // Reads the tracked value from a state object: the configured attribute in
  // attribute mode, otherwise the entity state. In attribute mode the entity
  // itself being unknown/unavailable still wins - there is no meaningful
  // attribute value while the entity is down, so that state is surfaced.
  private readTrackedValue(stateObj: any, entityConfig?: EntityConfig): any {
    const state = stateObj?.state;
    const attribute = this.getTrackedAttribute(entityConfig);
    if (attribute) {
      const lowerState = typeof state === 'string' ? state.toLowerCase() : '';
      if (lowerState === 'unknown' || lowerState === 'unavailable') return state;
      return stateObj?.attributes?.[attribute];
    }
    return state;
  }

  // Cache key for processedHistories. The same entity can be charted twice
  // (once by state, once by attribute) with different offsets, so the key
  // must cover the entity id, the tracked attribute, and the offset.
  private cacheKeyFor(entityConfig: string | EntityConfig): string {
    const entityId = typeof entityConfig === 'string' ? entityConfig : entityConfig.entity;
    const attribute = this.getTrackedAttribute(typeof entityConfig === 'string' ? undefined : entityConfig);
    const startOffset = typeof entityConfig === 'string'
      ? (this.config?.start_offset ?? 0)
      : (entityConfig.start_offset ?? this.config?.start_offset ?? 0);
    return `${entityId}_${attribute ?? 'state'}_${startOffset}`;
  }

  // Classifies the entity's current tracked value: are integer stored values
  // indices into state_colors (string-valued source) or readings (numeric /
  // boolean source)? Falls back to the previous classification while the
  // entity is unknown/unavailable or the attribute is missing.
  private currentValueIsStateIndex(entityConfig: EntityConfig, previous?: boolean): boolean {
    if (!this.getTrackedAttribute(entityConfig)) return this.stateModeIsStateIndex(entityConfig, previous);
    const stateObj = this.hass?.states[entityConfig.entity];
    // Check the entity's own state: readTrackedValue returns that state
    // ('unavailable', a string) while the entity is down, which would
    // otherwise classify a numeric attribute as index mode.
    const entityState = typeof stateObj?.state === 'string' ? stateObj.state.toLowerCase() : '';
    if (entityState === 'unknown' || entityState === 'unavailable') return previous ?? true;
    const raw = this.readTrackedValue(stateObj, entityConfig);
    if (typeof raw === 'string') return true;
    if (typeof raw === 'number' || typeof raw === 'boolean') return false;
    return previous ?? true;  // entity down: keep prior classification
  }

  // State mode classification. States are always strings, but a numeric
  // sensor's state ("2", "21.5") parses to a reading: when a state_colors map
  // is in scope (e.g. a card-level map meant for other entities), its integer
  // readings must not be colored and labeled as map entries. A state that
  // matches a map key is always an index, so maps with numeric keys ('1',
  // '2') keep working. While the entity is unknown/unavailable there is no
  // state to inspect: keep the previous classification, else use
  // unit_of_measurement / state_class, which only numeric sensors carry.
  private stateModeIsStateIndex(entityConfig: EntityConfig, previous?: boolean): boolean {
    const stateColors = this.getStateColors(entityConfig);
    if (!stateColors) return true;  // no map: index lookups never happen
    const stateObj = this.hass?.states[entityConfig.entity];
    const raw = stateObj?.state;
    if (typeof raw === 'string') {
      const trimmed = raw.trim();
      const lower = trimmed.toLowerCase();
      if (Object.keys(stateColors).some(k => k.toLowerCase() === lower)) return true;
      if (lower !== 'unknown' && lower !== 'unavailable') {
        return !(trimmed !== '' && Number.isFinite(Number(trimmed)));
      }
    }
    if (previous !== undefined) return previous;
    const attrs = stateObj?.attributes;
    return attrs?.unit_of_measurement === undefined && attrs?.state_class === undefined;
  }

  private parseState(state: any, entityConfig?: EntityConfig): number | null {
    if (typeof state === 'number') return state;
    // Attribute values can be real booleans (states are always strings).
    // They are readings: binary on/off, never state_colors indices (a bare
    // true -> 1 would otherwise be colored/labeled as the second configured
    // state wherever a state_colors map is in scope).
    if (typeof state === 'boolean') return state ? 1 : 0;
    if (typeof state === 'string') {
      const lowerState = state.toLowerCase();
      if (lowerState === 'unknown') return UNKNOWN_STATE;
      if (lowerState === 'unavailable') return UNAVAILABLE_STATE;

      const attributeMode = !!this.getTrackedAttribute(entityConfig);

      // Multi-state: check state_colors before binary on/off so that states like 'off'
      // in an HVAC context map to their configured index rather than binary 0.
      const stateColors = this.getStateColors(entityConfig);
      if (stateColors) {
        const keys = Object.keys(stateColors);
        const matchIndex = keys.findIndex(k => k.toLowerCase() === lowerState);
        if (matchIndex !== -1) return matchIndex;
        if (attributeMode) {
          // Attribute mode under a configured map: an unmatched value must
          // not alias through the binary on/off shortcut below - e.g.
          // hvac_action 'off' with a heating/idle map would otherwise be
          // colored as the first key. Numeric strings parse; anything else
          // renders as no data.
          const casted = parseFloat(state);
          return Number.isNaN(casted) ? null : casted;
        }
      }

      // No map configured (or state mode): binary on/off and custom
      // state_on/state_off labels still apply, so attribute values like
      // 'on'/'off' keep binary colors in attribute mode too.
      if (lowerState === 'off') return 0;
      if (lowerState === 'on') return 1;
      // Check configured state_on / state_off so custom states (e.g. 'home', 'not_home') map to binary 1/0
      const stateOnCfg = (entityConfig?.state_on ?? this.config.state_on ?? '').toLowerCase();
      const stateOffCfg = (entityConfig?.state_off ?? this.config.state_off ?? '').toLowerCase();
      if (stateOnCfg && lowerState === stateOnCfg) return 1;
      if (stateOffCfg && lowerState === stateOffCfg) return 0;
      const casted = parseFloat(state);
      if (!Number.isNaN(casted)) return casted;
    }
    return null;
  }

  private displayState(state: number | null, entityConfig: EntityConfig, allowStateIndex = true): string {
    // Handle special states first
    if (state === UNKNOWN_STATE) {
      return entityConfig.state_unknown ?? this.config.state_unknown ?? DEFAULTS.state_unknown;
    }
    if (state === UNAVAILABLE_STATE) {
      return entityConfig.state_unavailable ?? this.config.state_unavailable ?? DEFAULTS.state_unavailable;
    }

    // Multi-state: return the original state name for the given index
    const stateColors = this.getStateColors(entityConfig);
    if (stateColors && allowStateIndex && state !== null) {
      const keys = Object.keys(stateColors);
      if (Number.isInteger(state) && state >= 0 && state < keys.length) {
        return keys[state];
      }
    }

    // Only treat 0/1 as binary when no thresholds are configured and the entity
    // is not a numeric sensor. A numeric sensor whose reading happens to be 0 or 1
    // (e.g. PM2.5 = 1.0) must not be shown as On/Off.
    // This mirrors the guard in getColorForValue().
    const hasThresholds = !!(entityConfig.thresholds ?? this.config.thresholds);
    if (!hasThresholds && this.isBinaryValue(state) && !this.isNumericReading(entityConfig)) {
      const stateOn = entityConfig.state_on ?? this.config.state_on ?? DEFAULTS.state_on;
      const stateOff = entityConfig.state_off ?? this.config.state_off ?? DEFAULTS.state_off;
      return (state === 1) ? stateOn : stateOff;
    }

    // Numeric values
    if (typeof state === 'number') {
      const digits = entityConfig.digits ?? this.config.digits ?? DEFAULTS.digits;
      return state.toFixed(digits) + this.getUnit(entityConfig, allowStateIndex);
    }

    // Fallback
    return (state ?? 'N/A') + this.getUnit(entityConfig, allowStateIndex);
  }

  private isBinaryValue(value: number | null): boolean {
    return value === 0 || value === 1;
  }

  // True when the entity reports numeric readings (a state such as "1.0", or a
  // numeric attribute), so a stored 0 or 1 is a number, not off/on. Strings such
  // as "on"/"off"/"home" and boolean attributes are binary.
  //
  // A per-entity state_on/state_off, color_on/color_off or binary_colors is an
  // explicit request for binary display, so a sensor that reports 0/1 to mean
  // off/on can opt back in. Truthiness, not `!== undefined`: the editor stores a
  // cleared color field as ''.
  //
  // While the entity is unknown/unavailable there is no value to inspect. In
  // state mode, fall back to unit_of_measurement / state_class, which only
  // numeric sensors carry; otherwise keep the binary interpretation.
  private isNumericReading(entityConfig: EntityConfig): boolean {
    if (entityConfig.state_on || entityConfig.state_off ||
        entityConfig.color_on || entityConfig.color_off || entityConfig.binary_colors) {
      return false;
    }
    const stateObj = this.hass?.states[entityConfig.entity];
    const raw = this.readTrackedValue(stateObj, entityConfig);
    if (typeof raw === 'number') return Number.isFinite(raw);
    if (typeof raw === 'boolean') return false;
    if (typeof raw === 'string') {
      const trimmed = raw.trim();
      const lower = trimmed.toLowerCase();
      if (lower !== 'unknown' && lower !== 'unavailable') {
        return trimmed !== '' && Number.isFinite(Number(trimmed));
      }
    }
    if (this.getTrackedAttribute(entityConfig)) return false;
    const attrs = stateObj?.attributes;
    return attrs?.unit_of_measurement !== undefined || attrs?.state_class !== undefined;
  }

  private getBinaryColors(entityConfig: EntityConfig): ThresholdConfig[] {
    // Per-entity binary_colors object
    if (entityConfig.binary_colors) {
      return [
        { value: 0, color: entityConfig.binary_colors.off || entityConfig.binary_colors[0] || DEFAULTS.color_off },
        { value: 1, color: entityConfig.binary_colors.on || entityConfig.binary_colors[1] || DEFAULTS.color_on }
      ];
    }

    // Per-entity color_on/color_off
    if (entityConfig.color_on || entityConfig.color_off) {
      return [
        { value: 0, color: entityConfig.color_off || DEFAULTS.color_off },
        { value: 1, color: entityConfig.color_on || DEFAULTS.color_on }
      ];
    }

    // Global binary_colors object
    if (this.config.binary_colors) {
      return [
        { value: 0, color: this.config.binary_colors.off || this.config.binary_colors[0] || DEFAULTS.color_off },
        { value: 1, color: this.config.binary_colors.on || this.config.binary_colors[1] || DEFAULTS.color_on }
      ];
    }

    // Global color_on/color_off
    if (this.config.color_on || this.config.color_off) {
      return [
        { value: 0, color: this.config.color_off || DEFAULTS.color_off },
        { value: 1, color: this.config.color_on || DEFAULTS.color_on }
      ];
    }

    // Default fallback
    return DEFAULT_THRESHOLDS_BOOLEAN;
  }

  private getColorForValue(value: number | null, entityConfig: EntityConfig, allowStateIndex = true): string {
    // Null means no data exists for the bucket (e.g. before the entity was created).
    // Render transparent so the container background shows through as an empty track.
    if (value === null || isNaN(value)) return 'transparent';

    // Handle special states first
    if (value === UNKNOWN_STATE) {
      return entityConfig.color_unknown ?? this.config.color_unknown ?? DEFAULTS.color_unknown;
    }
    if (value === UNAVAILABLE_STATE) {
      return entityConfig.color_unavailable ?? this.config.color_unavailable ?? DEFAULTS.color_unavailable;
    }

    // Multi-state: look up color by index into state_colors keys
    const stateColors = this.getStateColors(entityConfig);
    if (stateColors && allowStateIndex) {
      const keys = Object.keys(stateColors);
      if (Number.isInteger(value) && value >= 0 && value < keys.length) {
        return stateColors[keys[value]] || '#666666';
      }
    }

    let thresholds = entityConfig.thresholds ?? this.config.thresholds;

    // Check if this is a binary value and apply binary colors. A numeric sensor
    // reading exactly 0 or 1 keeps the numeric thresholds (see isNumericReading).
    if (!thresholds && this.isBinaryValue(value) && !this.isNumericReading(entityConfig)) {
      thresholds = this.getBinaryColors(entityConfig);
    } else if (!thresholds) {
      thresholds = DEFAULT_THRESHOLDS_NUMERIC;
    }

    const gradient = entityConfig.gradient ?? this.config.gradient ?? DEFAULTS.gradient;
    if (!gradient) {
      let color = thresholds[0].color;
      for (const t of thresholds) {
        if (value >= t.value) {
          color = t.color;
        }
      }
      return color;
    }

    // Gradient mode
    for (let i = 0; i < thresholds.length - 1; i++) {
      const current = thresholds[i];
      const next = thresholds[i + 1];
      if (value >= current.value && value <= next.value) {
        const factor = (next.value - current.value === 0) ? 0 : (value - current.value) / (next.value - current.value);
        return this.interpolateColor(current.color, next.color, factor);
      }
    }
    return value < thresholds[0].value ? thresholds[0].color : thresholds[thresholds.length - 1].color;
  }

  private getUnit(entityConfig: EntityConfig, allowStateIndex = true): string {
    // An explicit unit override always applies - including `unit: ""`, which
    // suppresses the unit entirely (pre-existing behavior that must not
    // change in state mode). The entity's own unit_of_measurement describes
    // its STATE; a tracked attribute may have a different unit (or none -
    // climate's current_temperature has temperature_unit, not
    // unit_of_measurement), so for attribute readings the state unit is not
    // appended unless the user configured one. A numeric state in readings
    // mode keeps its own unit.
    const override = entityConfig.unit ?? this.config.unit;
    if (override !== undefined && override !== null) return override;
    if (!allowStateIndex && this.getTrackedAttribute(entityConfig)) return '';
    return this.hass.states[entityConfig.entity]?.attributes?.unit_of_measurement ?? '';
  }

  private interpolateColor(color1: string, color2: string, factor: number): string {
    const c1 = this.hexToRgb(color1);
    const c2 = this.hexToRgb(color2);
    const r = Math.round(c1.r + (c2.r - c1.r) * factor);
    const g = Math.round(c1.g + (c2.g - c1.g) * factor);
    const b = Math.round(c1.b + (c2.b - c1.b) * factor);
    return `rgb(${r}, ${g}, ${b})`;
  }

  private hexToRgb(hex: string): { r: number; g: number; b: number } {
    const res = /^#?([a-f\d]{2})([a-f\d]{2})([a-f\d]{2})$/i.exec(hex);
    return res ? { r: parseInt(res[1], 16), g: parseInt(res[2], 16), b: parseInt(res[3], 16) } : { r: 0, g: 0, b: 0 };
  }

  private getTimeLabel(index: number, totalIntervals: number, hours: number, startOffset: number = 0): string {
    // Calculate hours ago from "now", accounting for offset
    // With offset=0: rightmost bar is "now" (0h ago), leftmost is "hours" ago
    // With offset=24: rightmost bar is "24h ago", leftmost is "24+hours" ago
    const intervalHoursAgo = (hours * (totalIntervals - index)) / totalIntervals;
    const actualHoursAgo = intervalHoursAgo + startOffset;

    // The tooltip is the detail view for a single cell, so it always shows
    // concrete clock times regardless of `label_format` (which controls the
    // compact axis labels underneath the chart, not this).
    const date = new Date(Date.now() - actualHoursAgo * 60 * 60 * 1000);
    const nextDate = new Date(date.getTime() + (hours / totalIntervals) * 60 * 60 * 1000);

    const locale = this.hass?.locale?.language || this.hass?.language || undefined;
    const timeFormatter = new Intl.DateTimeFormat(locale, {
      hour: 'numeric',
      minute: '2-digit'
    });

    // Once the visible span passes 24 hours, two cells exactly a day apart
    // would render identical times, so qualify the start with its weekday.
    const totalSpanHours = hours + startOffset;
    const HOURS_PER_DAY = 24;
    if (totalSpanHours > HOURS_PER_DAY) {
      const weekdayFormatter = new Intl.DateTimeFormat(locale, { weekday: 'short' });
      return `${weekdayFormatter.format(date)} ${timeFormatter.format(date)} - ${timeFormatter.format(nextDate)}`;
    }

    return `${timeFormatter.format(date)} - ${timeFormatter.format(nextDate)}`;
  }

  private _handleEntityClick(entityId: string, e: Event): void {
    e.stopPropagation();
    const event = new CustomEvent('hass-more-info', {
      bubbles: true,
      composed: true,
      detail: { entityId }
    });
    this.dispatchEvent(event);
  }

  private t(key: string): string {
    return (this.translations[this.language]?.[key]) || this.translations.en[key] || key;
  }

  protected render() {
    if (!this.config || !this.hass) {
      return html``;
    }

    return html`
      ${this.config.show_title !== false && this.config.title ? html`
        <div class="card-header">
          <span>${this.config.title}</span>
        </div>
      ` : ''}
      ${this.config.entities.map(entityConfig => this._renderEntity(entityConfig))}
    `;
  }

  private _renderEntity(entityConfig: string | EntityConfig) {
    const entityObj: EntityConfig = typeof entityConfig === 'string' ? { entity: entityConfig } : entityConfig;
    const entityId = entityObj.entity;
    const entity = this.hass.states[entityId];

    if (!entity) {
      return html`
        <div class="error">
          <ha-icon icon="mdi:alert-circle" aria-hidden="true"></ha-icon>
          <span><strong>Error:</strong> Entity not found: ${entityId}</span>
        </div>
      `;
    }

    const name = entityObj.name || entity.attributes.friendly_name || entityId;

    // Resolve icon. Precedence: per-entity configured icon, then global
    // configured icon, then the entity's own icon attribute, then a
    // domain-based default. The configured overrides must win so that the
    // "Custom Icon" editor field (e.g. mdi:power-cycle) actually takes effect.
    let icon = entityObj.icon || this.config.icon || entity.attributes?.icon;
    if (!icon) {
      const domain = entityId.split('.')[0];
      icon = DEFAULT_DOMAIN_ICONS[domain] || 'mdi:bookmark';
    }

    // Check if icon should be shown
    const showIcons = entityObj.show_icons !== undefined ? entityObj.show_icons : this.config.show_icons;

    // Get offset for this entity
    const startOffset = entityObj.start_offset ?? this.config.start_offset ?? 0;

    // Use composite key to support same entity with different attributes/offsets
    const cacheKey = this.cacheKeyFor(entityObj);

    // Get history data using composite key
    const historyData = this.processedHistories[cacheKey]?.data || [];

    const trackedRaw = this.readTrackedValue(entity, entityObj);
    const current = this.parseState(trackedRaw, entityObj);

    // For offset entities, don't append current state (it's historical data)
    // For non-offset entities, append current state as the last bar
    const history = startOffset > 0
      ? historyData.map(d => d.value)
      : [...historyData.map(d => d.value), current];

    const [actualMin, actualMax] = this.getMinMax(history);

    const showLabels = entityObj.show_labels ?? this.config.show_labels;
    const labelCount = entityObj.label_count ?? this.config.label_count ?? DEFAULTS.label_count;
    const labelFormat = entityObj.label_format ?? this.config.label_format ?? DEFAULTS.label_format;
    const showMinMax = entityObj.show_min_max ?? this.config.show_min_max;
    const showCurrent = entityObj.show_current ?? this.config.show_current;
    const hours = entityObj.hours ?? this.config.hours!;
    const intervals = entityObj.intervals ?? this.config.intervals!;
    const inlineLayout = entityObj.inline_layout ?? this.config.inline_layout;

    // Whether non-null integer values are state_colors indices (a state or a
    // string-valued tracked attribute) or readings (a numeric state or a
    // numeric/boolean attribute). Recorded when the history was processed;
    // before the first fetch, classify from the current value.
    const stateIndexMode = this.processedHistories[cacheKey]?.stateIndex ?? this.currentValueIsStateIndex(entityObj);

    // Build evenly-spaced time labels. label_count=1 gives [start, end].
    // label_count=N gives N+1 labels spaced (hours/N) apart, capped at hours.
    const segments = Math.max(1, Math.min(Math.round(labelCount), hours));
    const endTime = Date.now() - startOffset * 60 * 60 * 1000;
    const timeLabels = Array.from({ length: segments + 1 }, (_, i) => {
      const hoursAgo = (hours + startOffset) - (i * hours / segments);
      if (labelFormat === 'relative') {
        if (hoursAgo <= startOffset && startOffset === 0) return this.t('now');
        return `${Math.round(hoursAgo)}${this.t('hours_ago')}`;
      }
      const ts = new Date(endTime - (segments - i) * (hours / segments) * 60 * 60 * 1000);
      return ts.toLocaleTimeString([], labelFormat === '12h'
        ? { hour: 'numeric', minute: '2-digit', hour12: true }
        : { hour: '2-digit', minute: '2-digit', hour12: false });
    });

    // Render waterfall bars
    const waterfallBars = html`
      ${history.map((value, index) => {
        const isLast = index === history.length - 1;
        const color = this.getColorForValue(value, entityObj, stateIndexMode);
        const title = `${this.getTimeLabel(index, intervals, hours, startOffset)} : ${value !== null ? this.displayState(value, entityObj, stateIndexMode) : this.t('no_data')}`;
        return html`
          <div
            class="bar-segment ${isLast ? 'last-bar' : ''}"
            style="background-color: ${color};"
            title=${title}>
          </div>
        `;
      })}
    `;

    // Inline layout
    if (inlineLayout) {
      return html`
        <div class="entity-inline-container" @click=${(e: Event) => this._handleEntityClick(entityId, e)}>
          <div class="entity-inline-name">
            ${showIcons ? html`<ha-icon class="entity-icon" .icon=${icon}></ha-icon>` : ''}
            <button type="button" class="entity-name" aria-haspopup="dialog">${name}</button>
          </div>
          <div class="entity-inline-graph">
            <div class="waterfall-container">
              ${waterfallBars}
            </div>
            ${showLabels ? html`
              <div class="labels">
                ${timeLabels.map(l => html`<span>${l}</span>`)}
              </div>
            ` : ''}
          </div>
          ${showCurrent ? html`<div class="entity-inline-value">${this.displayState(current, entityObj, stateIndexMode)}</div>` : ''}
        </div>
        ${showMinMax ? html`
          <div class="min-max-label">
            ${this.t('min_label')}: ${this.displayState(actualMin, entityObj, stateIndexMode)} / ${this.t('max_label')}: ${this.displayState(actualMax, entityObj, stateIndexMode)}
          </div>
        ` : ''}
      `;
    }

    // Default layout
    return html`
      <div class="entity-container" @click=${(e: Event) => this._handleEntityClick(entityId, e)}>
        <div class="entity-header">
          ${showIcons ? html`<ha-icon class="entity-icon" .icon=${icon}></ha-icon>` : ''}
          <button type="button" class="entity-name" aria-haspopup="dialog">${name}</button>
          ${showCurrent ? html`<span class="current-value">${this.displayState(current, entityObj, stateIndexMode)}</span>` : ''}
        </div>
        <div class="waterfall-container">
          ${waterfallBars}
        </div>
        ${showLabels ? html`
          <div class="labels">
            ${timeLabels.map(l => html`<span>${l}</span>`)}
          </div>
        ` : ''}
        ${showMinMax ? html`
          <div class="min-max-label">
            ${this.t('min_label')}: ${this.displayState(actualMin, entityObj, stateIndexMode)} / ${this.t('max_label')}: ${this.displayState(actualMax, entityObj, stateIndexMode)}
          </div>
        ` : ''}
      </div>
    `;
  }

  getCardSize(): number {
    return this.config?.entities?.length * 2 || 2;
  }

  // Sections view (grid layout) sizing - 12-column grid system. rows: 'auto' makes the card
  // exactly as tall as its entities; a fixed 3 rows was shorter than a card with more than
  // one entity, so its rows drew outside the card, under the card below (guide D7). Rows the
  // user sets in the Layout tab still override 'auto': the card fills them and clips at its
  // edge (:host overflow)
  getGridOptions() {
    return {
      rows: 'auto',
      columns: 12,
      min_columns: 6,
    };
  }
}

// Register custom element with guard to prevent duplicate registration
if (!customElements.get('waterfall-history-card')) {
  customElements.define('waterfall-history-card', WaterfallHistoryCard);
}

declare global {
  interface HTMLElementTagNameMap {
    'waterfall-history-card': WaterfallHistoryCard;
  }
}

// Register with Home Assistant card picker
(window as any).customCards = (window as any).customCards || [];
(window as any).customCards.push({
  type: 'waterfall-history-card',
  name: 'Waterfall History Card',
  description: 'A horizontal waterfall display for historical sensor data with visual editor',
  preview: true,
});

console.info(
  `%c WATERFALL-HISTORY-CARD %c ${CARD_VERSION} `,
  'color: black; background: #F2720C; font-weight: 600;',
  'color: black; background: #00a5c9; font-weight: 600;'
);
