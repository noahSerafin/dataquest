export interface PlayerCollection {
  pieces: string[];
  admins: string[];
  bosses: string[];
  items: string[];
}

export interface PlayerStats {
  osStats: Record<string, { totalWins: number; winsByStake: Record<number, number>; lastStake?: number }>;
  usageStats?: {
    programs: Record<string, number>;
    items: Record<string, number>;
    admins: Record<string, number>;
  };
  hasPlayedOnce?: boolean;
  highestDifficulty?: number;
}

const COLLECTION_KEY = 'dataquest_collection';
const STATS_KEY = 'dataquest_stats';

export const StorageManager = {
  unlocksDisabled: false,

  getCollection(): PlayerCollection {
    const data = localStorage.getItem(COLLECTION_KEY);
    if (data) {
      try {
        const parsed = JSON.parse(data);

        return {
          pieces: parsed.pieces ?? [],
          admins: parsed.admins ?? [],
          bosses: parsed.bosses ?? [],
          items: parsed.items ?? []
        };
      } catch (e) {
        console.error("Error parsing collection data", e);
      }
    }
    return { pieces: [], admins: [], bosses: [], items: [] };
  },

  saveCollection(collection: PlayerCollection) {
    localStorage.setItem(COLLECTION_KEY, JSON.stringify(collection));
    window.dispatchEvent(new CustomEvent('storageManagerCollection', { detail: collection }));
  },

  unlockPiece(name: string) {
    if (this.unlocksDisabled) return;
    const col = this.getCollection();
    if (!col.pieces.includes(name)) {
      col.pieces.push(name);
      this.saveCollection(col);
    }
  },

  unlockAdmin(name: string) {
    if (this.unlocksDisabled) return;
    const col = this.getCollection();
    if (!col.admins.includes(name)) {
      col.admins.push(name);
      this.saveCollection(col);
    }
  },

  unlockBoss(name: string) {
    if (this.unlocksDisabled) return;
    const col = this.getCollection();
    if (!col.bosses) col.bosses = [];
    if (!col.bosses.includes(name)) {
      col.bosses.push(name);
      this.saveCollection(col);
    }
  },

  unlockItem(name: string) {
    if (this.unlocksDisabled) return;
    const col = this.getCollection();
    if (!col.items.includes(name)) {
      col.items.push(name);
      this.saveCollection(col);
    }
  },

  getStats(): PlayerStats {
    const data = localStorage.getItem(STATS_KEY);
    if (data) {
      try {
        const stats = JSON.parse(data);
        if (!stats.usageStats) {
          stats.usageStats = { programs: {}, items: {}, admins: {} };
        }
        return stats;
      } catch (e) {
        console.error("Error parsing stats data", e);
      }
    }
    return { osStats: {}, usageStats: { programs: {}, items: {}, admins: {} } };
  },

  saveStats(stats: PlayerStats) {
    localStorage.setItem(STATS_KEY, JSON.stringify(stats));
    window.dispatchEvent(new CustomEvent('storageManagerStats', { detail: stats }));
  },

  recordOS(osunicode: string) {
    if (this.unlocksDisabled) return;
    const stats = this.getStats();
    if (!stats.osStats[osunicode]) {
      stats.osStats[osunicode] = { totalWins: 0, winsByStake: {} };
      this.saveStats(stats);
    }
  },

  recordWin(osunicode: string, stake: number) {
    if (this.unlocksDisabled) return;
    const stats = this.getStats();
    if (!stats.osStats[osunicode]) {
      stats.osStats[osunicode] = { totalWins: 0, winsByStake: {} };
    }
    stats.osStats[osunicode].totalWins++;
    
    if (!stats.osStats[osunicode].winsByStake[stake]) {
      stats.osStats[osunicode].winsByStake[stake] = 0;
    }
    stats.osStats[osunicode].winsByStake[stake]++;

    this.saveStats(stats);
  },

  recordUsage(type: 'programs' | 'items' | 'admins', name: string) {
    if (this.unlocksDisabled) return;
    const stats = this.getStats();
    if (!stats.usageStats) {
      stats.usageStats = { programs: {}, items: {}, admins: {} };
    }
    if (!stats.usageStats[type][name]) {
      stats.usageStats[type][name] = 0;
    }
    stats.usageStats[type][name]++;
    this.saveStats(stats);
  },

  hasAnyWin(): boolean {
    const stats = this.getStats();
    return Object.values(stats.osStats).some(os => os.totalWins > 0);
  },

  getHasPlayedOnce(): boolean {
    const stats = this.getStats();
    return !!stats.hasPlayedOnce;
  },

  setHasPlayedOnce() {
    if (this.unlocksDisabled) return;
    const stats = this.getStats();
    if (!stats.hasPlayedOnce) {
      stats.hasPlayedOnce = true;
      this.saveStats(stats);
    }
  },

  recordDifficultyReached(difficulty: number) {
    if (this.unlocksDisabled) return;
    const stats = this.getStats();
    if ((stats.highestDifficulty ?? 0) < difficulty) {
      stats.highestDifficulty = difficulty;
      this.saveStats(stats);
    }
  },

  hasBeatLevel(difficulty: number): boolean {
    const stats = this.getStats();
    return (stats.highestDifficulty ?? 0) >= difficulty;
  },

  getUniqueWinsCount(): number {
    const stats = this.getStats();
    return Object.values(stats.osStats).filter(os => os.totalWins > 0).length;
  },

  hasStakeWin(stake: number): boolean {
    const stats = this.getStats();
    return Object.values(stats.osStats).some(os => (os.winsByStake[stake] || 0) > 0);
  },

  getWinningStakesForOS(osunicode: string): number[] {
    const stats = this.getStats();
    if (!stats.osStats[osunicode]) return [];
    const wins = stats.osStats[osunicode].winsByStake;
    return Object.keys(wins)
      .map(k => parseInt(k, 10))
      .filter(k => wins[k] > 0)
      .sort((a, b) => a - b);
  },

  getLastStakeForOS(osunicode: string): number {
    const stats = this.getStats();
    return stats.osStats[osunicode]?.lastStake ?? 0;
  },

  setLastStakeForOS(osunicode: string, stake: number) {
    const stats = this.getStats();
    if (!stats.osStats[osunicode]) {
      stats.osStats[osunicode] = { totalWins: 0, winsByStake: {} };
    }
    stats.osStats[osunicode].lastStake = stake;
    this.saveStats(stats);
  },

  getSavedGame(): any | null {
    const data = localStorage.getItem('dataquest_save_game');
    if (data) {
      try {
        return JSON.parse(data);
      } catch (e) {
        console.error("Error parsing save game data", e);
      }
    }
    return null;
  },

  saveGame(state: any) {
    localStorage.setItem('dataquest_save_game', JSON.stringify(state));
  },

  hasSaveGame(): boolean {
    return !!localStorage.getItem('dataquest_save_game');
  },

  clearSaveGame() {
    localStorage.removeItem('dataquest_save_game');
  },

  getPinnedGame(): any | null {
    const data = localStorage.getItem('dataquest_pinned_save');
    if (data) {
      try {
        return JSON.parse(data);
      } catch (e) {
        console.error("Error parsing pinned save game data", e);
      }
    }
    return null;
  },

  savePinnedGame(state: any) {
    localStorage.setItem('dataquest_pinned_save', JSON.stringify(state));
  },

  hasPinnedGame(): boolean {
    return !!localStorage.getItem('dataquest_pinned_save');
  },

  clearPinnedGame() {
    localStorage.removeItem('dataquest_pinned_save');
  },

  getCampaignSlots(): any[] {
    const data = localStorage.getItem('dataquest_campaign_slots');
    if (data) {
      try {
        const parsed = JSON.parse(data);
        if (Array.isArray(parsed) && parsed.length === 3) {
          return parsed;
        }
      } catch (e) {
        console.error("Error parsing campaign slots data", e);
      }
    }
    return [
      { isEmpty: true },
      { isEmpty: true },
      { isEmpty: true }
    ];
  },

  saveCampaignSlot(index: number, state: any, metadata: any) {
    const slots = this.getCampaignSlots();
    slots[index] = {
      isEmpty: false,
      metadata: metadata,
      state: state
    };
    localStorage.setItem('dataquest_campaign_slots', JSON.stringify(slots));
  },

  loadCampaignSlot(index: number): any | null {
    const slots = this.getCampaignSlots();
    if (slots[index] && !slots[index].isEmpty) {
      return slots[index].state;
    }
    return null;
  },
  
  clearCampaignSlot(index: number) {
    const slots = this.getCampaignSlots();
    slots[index] = { isEmpty: true };
    localStorage.setItem('dataquest_campaign_slots', JSON.stringify(slots));
  },

  clearAllData() {
    localStorage.removeItem(COLLECTION_KEY);
    localStorage.removeItem(STATS_KEY);
    localStorage.removeItem('dataquest_save_game');
    localStorage.removeItem('dataquest_pinned_save');
    localStorage.removeItem('dataquest_campaign_slots');
    window.dispatchEvent(new CustomEvent('storageManagerCollection', { detail: { pieces: [], admins: [], bosses: [], items: [] } }));
    window.dispatchEvent(new CustomEvent('storageManagerStats', { detail: { osStats: {}, usageStats: { programs: {}, items: {}, admins: {} } } }));
  }
};
