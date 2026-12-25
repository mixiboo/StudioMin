"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.ticketSystem = exports.TicketSystemManager = void 0;
const fs_1 = __importDefault(require("fs"));
const path_1 = __importDefault(require("path"));
const DATA_FILE = path_1.default.join(process.cwd(), 'ticket_system.json');
class TicketSystemManager {
    constructor() {
        this.data = {};
        this.loadData();
    }
    loadData() { try {
        if (fs_1.default.existsSync(DATA_FILE))
            this.data = JSON.parse(fs_1.default.readFileSync(DATA_FILE, 'utf-8'));
    }
    catch {
        this.data = {};
    } }
    saveData() { try {
        fs_1.default.writeFileSync(DATA_FILE, JSON.stringify(this.data, null, 2), 'utf-8');
    }
    catch (error) {
        console.error('티켓 설정 저장 오류:', error);
    } }
    ensureGuildData(guildId) { if (!this.data[guildId])
        this.data[guildId] = { activeTickets: [] }; }
    setSetup(guildId, setup) { this.ensureGuildData(guildId); this.data[guildId].setup = setup; this.saveData(); }
    getSetup(guildId) { return this.data[guildId]?.setup; }
    addTicket(guildId, ticket) { this.ensureGuildData(guildId); this.data[guildId].activeTickets.push(ticket); this.saveData(); }
    hasActiveTicket(guildId, userId) { return this.data[guildId]?.activeTickets.some(t => t.userId === userId && t.active) ?? false; }
    getTicketByChannel(guildId, channelId) { return this.data[guildId]?.activeTickets.find(t => t.channelId === channelId); }
    getActiveTickets(guildId) { return this.data[guildId]?.activeTickets.filter(t => t.active) ?? []; }
    closeTicket(guildId, channelId) { const g = this.data[guildId]; if (!g)
        return; const t = g.activeTickets.find(t => t.channelId === channelId); if (t) {
        t.active = false;
        this.saveData();
    } }
    deleteUserClosed(guildId, userId) { const g = this.data[guildId]; if (!g)
        return false; const n = g.activeTickets.length; g.activeTickets = g.activeTickets.filter(t => t.active || t.userId !== userId); if (g.activeTickets.length === n)
        return false; this.saveData(); return true; }
    deleteGuild(guildId) { if (!(guildId in this.data))
        return false; delete this.data[guildId]; this.saveData(); return true; }
}
exports.TicketSystemManager = TicketSystemManager;
exports.ticketSystem = new TicketSystemManager();
