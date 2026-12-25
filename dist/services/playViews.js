"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.petMessage = petMessage;
exports.careText = careText;
exports.petBoardEmbed = petBoardEmbed;
exports.badgeMessage = badgeMessage;
exports.cardMessage = cardMessage;
exports.cardEditor = cardEditor;
exports.requestMessage = requestMessage;
exports.bondListMessage = bondListMessage;
exports.missionEmbed = missionEmbed;
exports.activityMessage = activityMessage;
exports.activityBoardEmbed = activityBoardEmbed;
exports.confessModal = confessModal;
exports.handlePlayInteraction = handlePlayInteraction;
const discord_js_1 = require("discord.js");
const fun_1 = require("./fun");
const playData_1 = require("./playData");
const playPets_1 = require("./playPets");
const playBadges_1 = require("./playBadges");
const playCard_1 = require("./playCard");
const playBonds_1 = require("./playBonds");
const playMissions_1 = require("./playMissions");
const playActivity_1 = require("./playActivity");
const playConfess_1 = require("./playConfess");
const playRun_1 = require("./playRun");
const dashboardLink_1 = require("../utils/dashboardLink");
const COLOR = 0x9b7fd4;
const btn = (id, label, emoji, style = discord_js_1.ButtonStyle.Secondary) => new discord_js_1.ButtonBuilder().setCustomId(id).setLabel(label).setEmoji(emoji).setStyle(style);
const row = (...b) => new discord_js_1.ActionRowBuilder().addComponents(b);
const gauge = (n, max = 100) => { const f = Math.max(0, Math.min(10, Math.round(n / max * 10))); return '▰'.repeat(f) + '▱'.repeat(10 - f); };
const md = (s) => (0, discord_js_1.escapeMarkdown)(s);
const nameIn = (guild, id) => guild.members.cache.get(id)?.displayName || guild.client.users.cache.get(id)?.username || '알 수 없는 멤버';
function petMessage(guild, ownerId) {
    const p = (0, playPets_1.petOf)(guild.id, ownerId), s = (0, playData_1.playSettings)(guild.id);
    if (!p)
        return { embeds: [new discord_js_1.EmbedBuilder().setColor(COLOR).setTitle('🥚 아직 펫이 없어요').setDescription(`<@${ownerId}>님은 아직 펫을 키우지 않아요.\n**/펫 입양** 으로 한 마리를 데려와 보세요!\n\n${playPets_1.STARTERS.map(([, x]) => `${x.adult} ${x.name}`).join(' · ')}`)], components: (0, dashboardLink_1.withDashboard)([], 'pet', guild.id, '대시보드에서 데려오기', '🐾') };
    const crown = p.crown ? p.crown + ' ' : '';
    return { embeds: [new discord_js_1.EmbedBuilder().setColor(COLOR).setTitle(`${crown}${p.emoji} ${md(p.name)}`).setDescription(`<@${ownerId}>님의 ${p.stageName} ${(0, playData_1.josa)(p.speciesName, '이에요', '예요')}. **${p.mood}**`)
                .addFields({ name: `⭐ 레벨 ${p.level}`, value: `${gauge(p.current, p.needed)} ${p.current}/${p.needed}` }, { name: '🥣 배부름', value: `${gauge(p.full)} ${p.full}%`, inline: true }, { name: '💛 기분', value: `${gauge(p.happy)} ${p.happy}%`, inline: true })
                .setFooter({ text: '누구나 먹이 버튼으로 밥을 줄 수 있어요. 포인트는 누른 사람이 내요.' })],
        components: [row(...Object.keys(playPets_1.FOODS).map(k => btn(`play:feed:${k}:${ownerId}`, `${playPets_1.FOODS[k].name} ${s[playPets_1.FOODS[k].price].toLocaleString()}P`, playPets_1.FOODS[k].emoji)), btn(`play:petplay:${ownerId}`, '놀아주기', '🧶', discord_js_1.ButtonStyle.Primary)), ...(0, dashboardLink_1.withDashboard)([], 'pet', guild.id, '펫 화면', '🐾')] };
}
function careText(r, action) {
    const why = [r.bonus ? `하루 첫 돌봄 +${r.bonus}` : '', r.doubled ? '첫날 2배' : ''].filter(Boolean).join(', ');
    return `${action && action + ' '}경험치 **+${r.exp}**` + (why ? ` (${why})` : '') + (r.points ? ` · 💰 +${r.points}포인트` : '') + (r.cost ? ` · ${r.cost.toLocaleString()}포인트 사용` : '') + (r.evolved ? `\n✨ **${md(r.pet.name)}**의 모습이 바뀌었어요! 이제 **${r.pet.stageName}** ${r.pet.emoji}` : r.leveled ? `\n⬆️ **${md(r.pet.name)}** 레벨 ${r.pet.level} 달성!` : '');
}
function petBoardEmbed(guild) {
    const l = (0, playPets_1.petBoard)(guild.id);
    return new discord_js_1.EmbedBuilder().setColor(COLOR).setTitle('🐾 펫 순위').setDescription(l.length ? l.map((p, i) => `${['🥇', '🥈', '🥉'][i] || `**${i + 1}.**`} ${p.emoji} **${md(p.name)}** 레벨 ${p.level} · <@${p.id}>`).join('\n') : '아직 펫을 키우는 사람이 없어요. /펫 입양 으로 첫 번째가 되어 보세요!');
}
function badgeMessage(guild, userId, mine) {
    const l = (0, playBadges_1.badgeList)(guild.id, userId), got = l.filter(b => b.at), next = l.filter(b => !b.at).sort((a, b) => b.now / b.goal - a.now / a.goal).slice(0, 6), feat = (0, playBadges_1.featuredBadges)(guild.id, userId);
    const e = new discord_js_1.EmbedBuilder().setColor(COLOR).setTitle(`🏅 ${md(nameIn(guild, userId))}님의 업적`).setDescription(`뱃지 **${got.length}/${l.length}개**${feat.length ? `\n대표: ${feat.map(b => `${b.emoji} ${b.name}`).join(' · ')}` : ''}\n\n${Object.entries(playBadges_1.BADGE_CATS).map(([c, n]) => { const all = l.filter(b => b.cat === c), have = all.filter(b => b.at); return `**${n}** ${have.length}/${all.length}${have.length ? '\n' + have.map(b => `${b.emoji} ${b.name}`).join(' · ') : ''}`; }).join('\n')}`.slice(0, 4096));
    if (next.length)
        e.addFields({ name: '곧 얻을 수 있어요', value: next.map(b => `${b.emoji} **${b.name}** (${playBadges_1.TIER_NAMES[b.tier]}) ${b.desc}\n${gauge(b.now, b.goal)} ${b.now.toLocaleString()}/${b.goal.toLocaleString()}`).join('\n').slice(0, 1024) });
    return { embeds: [e], components: (0, dashboardLink_1.withDashboard)(mine && got.length ? [featuredRow(guild.id, userId)] : [], 'badges', guild.id, '업적 화면', '🏅') };
}
function featuredRow(guildId, userId) {
    const got = (0, playBadges_1.badgeList)(guildId, userId).filter(b => b.at), feat = new Set((0, playBadges_1.featuredBadges)(guildId, userId).map(b => b.id));
    const order = { gold: 0, silver: 1, bronze: 2 };
    got.sort((a, b) => Number(feat.has(b.id)) - Number(feat.has(a.id)) || order[a.tier] - order[b.tier]);
    const opts = got.slice(0, 25);
    return new discord_js_1.ActionRowBuilder().addComponents(new discord_js_1.StringSelectMenuBuilder().setCustomId('play:featured').setPlaceholder(`카드에 달 뱃지 고르기 (${playBadges_1.MAX_FEATURED}개까지)`).setMinValues(0).setMaxValues(Math.min(playBadges_1.MAX_FEATURED, opts.length))
        .addOptions(opts.map(b => ({ label: b.name, value: b.id, description: b.desc.slice(0, 100), emoji: b.emoji, default: feat.has(b.id) }))));
}
async function cardMessage(guild, userId, o = {}) {
    const m = guild.members.cache.get(userId) ?? await guild.members.fetch(userId).catch(() => null), name = m?.displayName ?? nameIn(guild, userId);
    const partner = (0, playBonds_1.bondsOf)(guild.id, userId).find(b => b.type === 'couple'), pid = partner && (partner.a === userId ? partner.b : partner.a);
    if (pid && !guild.members.cache.has(pid))
        await guild.members.fetch(pid).catch(() => null);
    const img = await (0, playCard_1.renderCard)(guild.id, userId, { name, avatarUrl: m?.displayAvatarURL({ extension: 'png', size: 256 }), partnerName: id => nameIn(guild, id), bg: o.bg }).catch(e => { console.error('프로필 카드 그리기 실패:', e?.message ?? e); return null; });
    const components = [...(0, dashboardLink_1.withDashboard)([row(btn('play:card:edit', '내 카드 꾸미기', '🎨'))], 'profile', guild.id, '프로필 화면', '🌐')];
    if (img)
        return { content: '', embeds: [], files: [new discord_js_1.AttachmentBuilder(img, { name: 'profile.png', description: `${name}님의 프로필 카드` })], components };
    const f = (0, fun_1.funUser)(guild.id, userId), pet = (0, playPets_1.petOf)(guild.id, userId);
    return { content: '', files: [], embeds: [new discord_js_1.EmbedBuilder().setColor(COLOR).setTitle(`${f.title ? `[${md(f.title)}] ` : ''}${md(name)}`).setDescription((0, playCard_1.cardStyle)(guild.id, userId).bio || null).addFields({ name: '포인트', value: f.points.toLocaleString(), inline: true }, { name: '펫', value: pet ? `${pet.emoji} ${md(pet.name)} 레벨 ${pet.level}` : '없어요', inline: true }, { name: '대표 뱃지', value: (0, playBadges_1.featuredBadges)(guild.id, userId).map(b => `${b.emoji} ${b.name}`).join(' · ') || '없어요' })], components };
}
function cardEditor(guildId, userId) {
    const s = (0, playCard_1.cardStyle)(guildId, userId), rows = [new discord_js_1.ActionRowBuilder().addComponents(new discord_js_1.StringSelectMenuBuilder().setCustomId('play:card:bg').setPlaceholder('배경 고르기')
            .addOptions(playCard_1.CARD_BGS.map(b => ({ label: b.name, value: b.id, description: s.owned.includes(b.id) ? '가지고 있어요' : `${b.price.toLocaleString()}포인트`, default: b.id === s.bg }))))];
    if ((0, playBadges_1.badgeList)(guildId, userId).some(b => b.at))
        rows.push(featuredRow(guildId, userId));
    rows.push(row(btn('play:card:bio', '한마디 쓰기', '✏️')));
    return { content: `🎨 **내 프로필 카드 꾸미기**\n한마디: ${s.bio ? md(s.bio) : '아직 없어요'}\n지금 ${(0, fun_1.funUser)(guildId, userId).points.toLocaleString()}포인트가 있어요. 칭호는 /상점 칭호 에서 바꿔요.`, components: (0, dashboardLink_1.withDashboard)(rows, 'profile', guildId, '미리 보며 꾸미기', '🌐') };
}
function requestMessage(guild, r, dm = false) {
    const n = playBonds_1.BOND_NAMES[r.type];
    return { content: dm ? '' : `<@${r.to}>`, embeds: [new discord_js_1.EmbedBuilder().setColor(0xf7a8c8).setTitle(`${playBonds_1.BOND_EMOJI[r.type]} ${n} 신청이 왔어요`).setDescription(`${dm ? `**${md(guild.name)}** 서버의 **${md(nameIn(guild, r.from))}**` : `<@${r.from}>`}님이 <@${r.to}>님에게 ${n === '커플' ? '커플을' : '친구를'} 맺자고 해요!\n3일 안에 답할 수 있어요.`)],
        components: [row(btn(`play:bond:y:${guild.id}:${r.id}`, '좋아요', '💖', discord_js_1.ButtonStyle.Success), btn(`play:bond:n:${guild.id}:${r.id}`, '다음에요', '🙏'))], allowedMentions: { users: [r.to] } };
}
function bondListMessage(guild, userId) {
    const list = (0, playBonds_1.bondsOf)(guild.id, userId).sort((a, b) => Number(b.type === 'couple') - Number(a.type === 'couple')).map(b => (0, playBonds_1.bondView)(guild.id, b, userId)), rq = (0, playBonds_1.requestsFor)(guild.id, userId);
    const e = new discord_js_1.EmbedBuilder().setColor(0xf7a8c8).setTitle('💕 내 단짝').setDescription(list.length ? list.map(b => `${playBonds_1.BOND_EMOJI[b.type]} <@${b.partner}> · ${playBonds_1.BOND_NAMES[b.type]} **${b.days.toLocaleString()}일째** (${b.since}부터)\n└ 같이 모은 포인트 **${b.points.toLocaleString()}**${b.next ? ` · ${b.next.name}까지 ${b.next.inDays ? `${b.next.inDays}일` : '바로 오늘!'}` : ''}`).join('\n') : '아직 맺은 사람이 없어요. /단짝 신청 으로 마음을 전해 보세요!');
    if (rq.sent.length)
        e.addFields({ name: '답을 기다리는 신청', value: rq.sent.map(r => `${playBonds_1.BOND_EMOJI[r.type]} <@${r.to}>`).join(' · ') });
    if (rq.received.length)
        e.addFields({ name: '받은 신청', value: rq.received.slice(0, 4).map(r => `${playBonds_1.BOND_EMOJI[r.type]} <@${r.from}>님의 ${playBonds_1.BOND_NAMES[r.type]} 신청`).join('\n') });
    const rows = rq.received.slice(0, 4).map(r => row(btn(`play:bond:y:${guild.id}:${r.id}`, `${nameIn(guild, r.from).slice(0, 40)}님 받기`, '💖', discord_js_1.ButtonStyle.Success), btn(`play:bond:n:${guild.id}:${r.id}`, '거절', '🙏')));
    return { embeds: [e], components: [...rows, ...(0, dashboardLink_1.withDashboard)([], 'friends', guild.id, '단짝 화면', '💕')] };
}
function missionEmbed(guildId, userId) {
    const v = (0, playMissions_1.missionView)(guildId, userId), left = v.missions.filter(m => !m.done).length;
    return new discord_js_1.EmbedBuilder().setColor(COLOR).setTitle('🎯 이번 주 미션').setDescription(v.missions.map(m => `${m.done ? '✅' : m.emoji} **${m.title}** · ${m.reward.toLocaleString()}포인트\n${gauge(m.count, m.target)} ${m.count}/${m.target}${m.unit}`).join('\n') + `\n\n🎁 모두 끝내면 **${v.bonus.toLocaleString()}포인트** 더 ${v.bonusDone ? '(받았어요!)' : `(${left}개 남음)`}`).setFooter({ text: `월요일 0시에 새 미션으로 바뀌어요 · 지금까지 ${v.total}개 완료` });
}
async function activityMessage(guild, userId) {
    const a = (0, playActivity_1.activityOf)(guild.id, userId), name = nameIn(guild, userId);
    const img = await (0, playCard_1.renderActivity)(name, a, (0, playCard_1.cardStyle)(guild.id, userId).bg).catch(e => { console.error('활동 그래프 그리기 실패:', e?.message ?? e); return null; });
    const text = `🎧 이번 주 음성방 **${(0, playActivity_1.minutesText)(a.total)}** · 채팅 **${a.chatTotal.toLocaleString()}번**${a.rank ? ` · 서버 **${a.rank}위**` : ''}${a.best !== null ? `\n가장 오래 논 날은 **${['월', '화', '수', '목', '금', '토', '일'][a.best]}요일**이에요.` : ''}`;
    return { content: text, files: img ? [new discord_js_1.AttachmentBuilder(img, { name: 'activity.png', description: `${name}님의 이번 주 음성방 활동 그래프` })] : [], components: (0, dashboardLink_1.withDashboard)([], 'activity', guild.id, '활동 화면', '📊') };
}
function activityBoardEmbed(guild) {
    const l = (0, playActivity_1.activityBoard)(guild.id);
    return new discord_js_1.EmbedBuilder().setColor(COLOR).setTitle('🎧 이번 주 음성방 순위').setDescription(l.length ? l.map((x, i) => `${['🥇', '🥈', '🥉'][i] || `**${i + 1}.**`} <@${x.id}> · **${(0, playActivity_1.minutesText)(x.minutes)}**`).join('\n') : '이번 주에는 아직 음성방 기록이 없어요.');
}
function confessModal(replyTo) {
    return new discord_js_1.ModalBuilder().setCustomId(replyTo ? `confess:send:${replyTo}` : 'confess:send').setTitle(replyTo ? `#${replyTo}에 익명으로 답하기` : '익명 고민함')
        .addComponents(new discord_js_1.ActionRowBuilder().addComponents(new discord_js_1.TextInputBuilder().setCustomId('text').setLabel(replyTo ? '답글' : '고민 (이름은 공개되지 않아요)').setPlaceholder(playConfess_1.ANON_NOTE.slice(0, 100)).setStyle(discord_js_1.TextInputStyle.Paragraph).setMinLength(2).setMaxLength(replyTo ? 1000 : 1500).setRequired(true)));
}
async function handlePlayInteraction(i) {
    if (!(i.isButton() || i.isStringSelectMenu() || i.isModalSubmit()) || !/^(play|confess):/.test(i.customId))
        return false;
    const [ns, a, b, c, d] = i.customId.split(':');
    try {
        if (ns === 'play' && a === 'bond' && i.isButton()) {
            const guild = i.client.guilds.cache.get(c);
            if (!guild)
                throw new Error('서버를 찾지 못했어요.');
            if (b === 'break') {
                (0, playBonds_1.breakBond)(c, d, i.user.id);
                await i.update({ content: '사이를 정리했어요.', embeds: [], components: [] });
                return true;
            }
            const public_ = i.inGuild() && !i.message.flags.has('Ephemeral');
            if (b === 'y') {
                const bond = (0, playBonds_1.acceptBond)(c, d, i.user.id);
                (0, playRun_1.progress)(c, bond.a);
                (0, playRun_1.progress)(c, bond.b);
                await i.update({ content: '', embeds: [new discord_js_1.EmbedBuilder().setColor(0xf7a8c8).setTitle(`${playBonds_1.BOND_EMOJI[bond.type]} 축하해요!`).setDescription(`${public_ ? `<@${bond.a}>님과 <@${bond.b}>님` : `**${md(nameIn(guild, bond.a))}**님과 **${md(nameIn(guild, bond.b))}**님`}이 오늘부터 **${playBonds_1.BOND_NAMES[bond.type]}**예요.\n기념일이 되면 제가 알려 드릴게요.`)], components: (0, dashboardLink_1.withDashboard)([], 'friends', c, '단짝 화면', '💕') });
            }
            else {
                const r = (0, playBonds_1.declineBond)(c, d, i.user.id);
                await i.update({ content: r.from === i.user.id ? '신청을 취소했어요.' : '이번에는 신청을 받지 않았어요.', embeds: [], components: [] });
            }
            return true;
        }
        if (!i.inCachedGuild()) {
            await i.reply({ content: '서버에서만 쓸 수 있어요.', ephemeral: true });
            return true;
        }
        const gid = i.guildId, uid = i.user.id;
        if (ns === 'confess') {
            if (a === 'open' && i.isButton())
                await i.showModal(confessModal());
            else if (a === 'reply' && i.isButton())
                await i.showModal(confessModal(Number(b)));
            else if (a === 'send' && i.isModalSubmit()) {
                await i.deferReply({ ephemeral: true });
                const text = i.fields.getTextInputValue('text');
                await i.editReply((b ? await (0, playConfess_1.replyConfession)(i.guild, uid, Number(b), text) : await (0, playConfess_1.postConfession)(i.guild, uid, text)).message);
            }
            return true;
        }
        if (a === 'feed' && i.isButton()) {
            const r = (0, playRun_1.doFeed)(gid, uid, c, b);
            await i.update(petMessage(i.guild, c));
            await i.followUp({ content: careText(r, `${playPets_1.FOODS[b].emoji} **${md(r.pet.name)}**에게 ${(0, playData_1.josa)(playPets_1.FOODS[b].name, '을', '를')} 줬어요.`) + (0, playRun_1.newsText)(gid, uid), ephemeral: true });
        }
        else if (a === 'petplay' && i.isButton()) {
            if (b !== uid)
                throw new Error('놀아주기는 주인만 할 수 있어요. 먹이는 누구나 줄 수 있어요!');
            const r = (0, playRun_1.doPlayPet)(gid, uid);
            await i.update(petMessage(i.guild, uid));
            await i.followUp({ content: careText(r, `🧶 **${md((0, playData_1.josa)(r.pet.name, '과', '와'))}** 신나게 놀았어요.`) + (0, playRun_1.newsText)(gid, uid), ephemeral: true });
        }
        else if (a === 'featured' && i.isStringSelectMenu()) {
            const l = (0, playBadges_1.setFeatured)(gid, uid, i.values);
            await i.reply({ content: l.length ? `🏅 대표 뱃지를 바꿨어요: ${l.map(x => playBadges_1.BADGES.find(z => z.id === x)).map(z => `${z.emoji} ${z.name}`).join(' · ')}` : '대표 뱃지를 모두 뗐어요.', ephemeral: true });
        }
        else if (a === 'card') {
            if (b === 'edit' && i.isButton())
                await i.reply({ ...cardEditor(gid, uid), ephemeral: true });
            else if (b === 'bio' && i.isButton())
                await i.showModal(new discord_js_1.ModalBuilder().setCustomId('play:card:biosave').setTitle('프로필 한마디').addComponents(new discord_js_1.ActionRowBuilder().addComponents(new discord_js_1.TextInputBuilder().setCustomId('bio').setLabel('한마디 (비우면 지워져요)').setStyle(discord_js_1.TextInputStyle.Short).setMaxLength(40).setRequired(false).setValue((0, playCard_1.cardStyle)(gid, uid).bio))));
            else if (b === 'biosave' && i.isModalSubmit()) {
                const t = (0, playCard_1.setBio)(gid, uid, i.fields.getTextInputValue('bio'));
                await i.reply({ content: t ? `✏️ 한마디를 바꿨어요: ${md(t)}` : '한마디를 지웠어요.', ephemeral: true, allowedMentions: { parse: [] } });
            }
            else if (b === 'bg' && i.isStringSelectMenu()) {
                await i.deferReply({ ephemeral: true });
                const bg = playCard_1.CARD_BGS.find(x => x.id === i.values[0]);
                if (!bg)
                    throw new Error('배경을 다시 골라 주세요.');
                const card = await cardMessage(i.guild, uid, { bg: bg.id });
                if ((0, playCard_1.cardStyle)(gid, uid).owned.includes(bg.id)) {
                    (0, playCard_1.chooseBg)(gid, uid, bg.id);
                    await i.editReply({ ...card, components: [], content: `🎨 배경을 **${bg.name}**, 이 모습으로 바꿨어요.` });
                }
                else
                    await i.editReply({ ...card, content: `**${bg.name}** 배경 미리보기예요. ${bg.price.toLocaleString()}포인트로 살까요? (지금 ${(0, fun_1.funUser)(gid, uid).points.toLocaleString()}포인트)`, components: [row(btn(`play:card:buy:${bg.id}`, '사서 쓰기', '🛍️', discord_js_1.ButtonStyle.Primary))] });
            }
            else if (b === 'buy' && i.isButton()) {
                const r = (0, playCard_1.chooseBg)(gid, uid, c);
                await i.update({ content: `🎨 **${r.bg.name}** 배경을 ${r.bought ? '사서 ' : ''}카드에 넣었어요. 남은 포인트: ${(0, fun_1.funUser)(gid, uid).points.toLocaleString()}`, components: [] });
            }
        }
    }
    catch (e) {
        const known = e instanceof Error && !('code' in e) && /[가-힣]/.test(e.message), content = known ? e.message : '처리하지 못했어요. 잠시 뒤에 다시 해 주세요.';
        if (!known)
            console.error('함께 놀기 버튼 처리 실패:', e?.message ?? e);
        if (i.deferred)
            await i.editReply({ content, components: [] }).catch(() => { });
        else if (i.replied)
            await i.followUp({ content, ephemeral: true }).catch(() => { });
        else
            await i.reply({ content, ephemeral: true }).catch(() => { });
    }
    return true;
}
