<script setup>
// 项目小组：我的小组列表 + 创建/加入 + 组内工作台（TeamDetail）
import { ref, computed, watch, onMounted } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { ElMessage, ElMessageBox } from 'element-plus';
import { KeyRound, Plus, UsersRound } from '@lucide/vue';
import { api } from '../api.js';
import auth, { clearAuth, patchUser } from '../auth.js';
import { displayName } from '../utils/displayName.js';
import TeamDetail from './TeamDetail.vue';
import PlanChat from './PlanChat.vue';

const router = useRouter();
const route = useRoute();

const teams = ref([]);
const loading = ref(false);
const selTeamId = ref(null);
const selTeam = computed(() => teams.value.find((t) => t.id === selTeamId.value) || null);

function selectByQuery(id) {
  const t = teams.value.find((x) => x.id === Number(id));
  if (t) selTeamId.value = t.id;
}
watch(selTeamId, (id) => {
  if (id) router.replace({ query: { ...route.query, team: id } }).catch(() => {});
});
watch(() => route.query.team, (id) => { if (id) selectByQuery(id); });

const showCreate = ref(false);
const showJoin = ref(false);
const showChat = ref(false);
const newTeam = ref({ name: '', desc: '', comp_id: null });
const joinCode = ref('');
const comps = ref([]);

async function loadComps() {
  try { comps.value = await api.competitions({ status: 'active' }); } catch { /* 不阻塞建组 */ }
}

async function load() {
  loading.value = true;
  try {
    const res = await api.me();
    patchUser(res.user);
    teams.value = res.teams || [];
    if (selTeamId.value && !teams.value.some((t) => t.id === selTeamId.value)) selTeamId.value = null;
    if (!selTeamId.value && teams.value.length) selTeamId.value = teams.value[0].id;
    if (route.query.team) selectByQuery(route.query.team);
  } catch (e) {
    if (e.message.includes('401') || e.message.includes('登录')) clearAuth();
    ElMessage.error(e.message);
  } finally {
    loading.value = false;
  }
}

async function create(chatResult) {
  if (!newTeam.value.name.trim()) return ElMessage.warning('请输入小组名称');
  loading.value = true;
  try {
    const card = chatResult ? { ...newTeam.value, departments: chatResult.departments, plan: chatResult.plan } : newTeam.value;
    const res = await api.teamCreate(card);
    if (res.ai_depts?.length) {
      ElMessage.success(`已创建「${res.name}」，已拆分为部门：${res.ai_depts.join('、')}（备赛计划已生成）`);
    } else if (res.plan_id) {
      ElMessage.success(`已创建「${res.name}」，备赛计划已生成`);
    } else {
      ElMessage.success(`已创建「${res.name}」，邀请码 ${res.invite_code}`);
    }
    showCreate.value = false;
    showChat.value = false;
    newTeam.value = { name: '', desc: '', comp_id: null };
    await load();
    if (teams.value.some((x) => x.id === res.id)) selTeamId.value = res.id;
  } catch (e) {
    ElMessage.error(e.message);
  } finally {
    loading.value = false;
  }
}

function normCode(input) {
  const s = String(input || '').trim();
  const m = s.match(/[?&](?:join|code)=([A-Za-z0-9]+)/);
  const raw = (m ? m[1] : s).toUpperCase().replace(/[^A-Z0-9]/g, '');
  return /^[A-Z0-9]{4,12}$/.test(raw) ? raw : '';
}

async function join() {
  const code = normCode(joinCode.value);
  if (!code) return ElMessage.warning('请输入 8 位邀请码，或直接粘贴邀请链接');
  loading.value = true;
  try {
    const res = await api.teamJoin(code);
    ElMessage.success(res.message);
    joinCode.value = '';
    showJoin.value = false;
    await load();
    if (teams.value.some((x) => x.id === res.id)) selTeamId.value = res.id;
  } catch (e) {
    ElMessage.error(e.message);
  } finally {
    loading.value = false;
  }
}

async function handleInviteLink() {
  const code = normCode(route.query.join);
  const cleanQuery = () => (selTeamId.value ? { team: selTeamId.value } : {});
  if (!code) { router.replace({ query: cleanQuery() }).catch(() => {}); return; }
  let info;
  try {
    info = await api.teamPeek(code);
  } catch (e) {
    ElMessage.error(e.message || '邀请链接无效');
    router.replace({ query: cleanQuery() }).catch(() => {});
    return;
  }
  if (info.is_member) {
    ElMessage.info(`你已在「${info.name}」中`);
    await load();
    if (teams.value.some((x) => x.id === info.id)) selTeamId.value = info.id;
    router.replace({ query: { team: info.id } }).catch(() => {});
    return;
  }
  try {
    await ElMessageBox.confirm(
      `组长 ${info.owner_name || '—'} 邀请你加入「${info.name}」，现有 ${info.member_count} 名成员。加入后可参与任务、汇报、考勤与团队协作。`,
      '小组邀请', { confirmButtonText: '加入小组', cancelButtonText: '暂不', type: 'info' }
    );
  } catch {
    router.replace({ query: cleanQuery() }).catch(() => {});
    return;
  }
  loading.value = true;
  try {
    const res = await api.teamJoin(code);
    ElMessage.success(res.message);
    await load();
    if (teams.value.some((x) => x.id === res.id)) selTeamId.value = res.id;
    router.replace({ query: { team: res.id } }).catch(() => {});
  } catch (e) {
    ElMessage.error(e.message);
    router.replace({ query: cleanQuery() }).catch(() => {});
  } finally {
    loading.value = false;
  }
}

onMounted(async () => {
  if (!auth.token) return;
  await load();
  loadComps();
  if (route.query.join) handleInviteLink();
});
</script>

<template>
  <div class="team-page collab-hub">
    <section v-if="!auth.token" class="collab-empty-state">
      <span class="collab-empty-icon"><UsersRound :size="28" /></span>
      <h2>项目协作需要登录</h2>
      <p>任务、汇报、考勤、资料和设备管理都在小组工作台中完成。</p>
      <router-link to="/login?redirect=/team"><el-button type="primary" size="large">去登录</el-button></router-link>
    </section>

    <template v-else>
      <header class="collab-head">
        <div class="collab-head-copy">
          <span class="collab-kicker">TEAM WORKSPACE</span>
          <h1>协作</h1>
          <p>{{ displayName(auth.user) }} · 已加入 {{ teams.length }} 个项目小组</p>
        </div>
        <div class="collab-head-actions">
          <el-button @click="showJoin = true"><KeyRound :size="16" />邀请码加入</el-button>
          <el-button type="primary" @click="showCreate = true"><Plus :size="16" />创建小组</el-button>
        </div>
      </header>

      <el-dialog v-model="showCreate" title="创建小组" width="500px" append-to-body destroy-on-close>
        <el-form label-position="top">
          <el-form-item label="关联竞赛（可暂不关联）">
            <el-select v-model="newTeam.comp_id" filterable placeholder="选择竞赛" style="width: 100%">
              <el-option :value="null" label="暂不关联竞赛，手动建组" />
              <el-option v-for="c in comps" :key="c.id" :label="c.name" :value="c.id" />
            </el-select>
          </el-form-item>
          <el-form-item label="小组名称">
            <el-input v-model="newTeam.name" maxlength="30" placeholder="如：智能车竞速组" />
          </el-form-item>
          <el-form-item label="小组简介">
            <el-input v-model="newTeam.desc" type="textarea" :rows="2" placeholder="选填" />
          </el-form-item>
          <div class="create-actions">
            <el-button type="success" plain @click="showChat = true">AI 对话建组</el-button>
            <el-button type="primary" :loading="loading" @click="create()">直接创建</el-button>
          </div>
          <p class="create-tip">关联竞赛后，AI 可自动拆分部门并生成备赛计划。</p>
        </el-form>
      </el-dialog>

      <PlanChat v-model="showChat" mode="team-create" :comp-id="newTeam.comp_id" @done="(r) => create(r)" />

      <el-dialog v-model="showJoin" title="邀请码加入" width="460px" append-to-body destroy-on-close>
        <el-form label-position="top">
          <el-form-item label="邀请码或邀请链接">
            <el-input v-model="joinCode" placeholder="8 位邀请码，或直接粘贴邀请链接" @keyup.enter="join" />
          </el-form-item>
          <el-button type="primary" :loading="loading" @click="join">加入小组</el-button>
        </el-form>
      </el-dialog>

      <div v-loading="loading" class="team-body">
        <section v-if="teams.length" class="team-switcher">
          <div class="team-switcher-title">
            <strong>切换小组</strong>
            <span>{{ teams.length }} 个项目</span>
          </div>
          <div class="team-switcher-list">
            <button
              v-for="t in teams"
              :key="t.id"
              type="button"
              class="team-option"
              :class="{ active: t.id === selTeamId }"
              @click="selTeamId = t.id"
            >
              <span class="team-option-avatar">{{ (t.name || '组').slice(0, 1) }}</span>
              <span class="team-option-copy">
                <strong>{{ t.name }}</strong>
                <small>{{ t.is_owner ? '组长' : (t.role_name || '成员') }} · {{ t.member_count || 0 }} 人</small>
              </span>
              <span v-if="t.id === selTeamId" class="team-option-active">当前</span>
            </button>
          </div>
        </section>

        <section v-else class="team-empty">
          <UsersRound :size="26" />
          <strong>还没有加入小组</strong>
          <span>创建一个新小组，或输入组长分享的邀请码。</span>
        </section>

        <TeamDetail v-if="selTeam" :key="selTeam.id" :team-id="selTeam.id" :my-role="selTeam.role_name" />
      </div>
    </template>
  </div>
</template>

<style lang="scss" scoped>
.collab-hub { background: transparent; }
.collab-empty-state {
  max-width: 500px; margin: 72px auto; padding: 34px; border: 1px solid var(--border); border-radius: 16px;
  background: var(--card-bg); text-align: center;
}
.collab-empty-icon {
  display: inline-flex; width: 54px; height: 54px; align-items: center; justify-content: center;
  border-radius: 15px; background: #172033; color: #fff;
}
.collab-empty-state h2 { margin: 14px 0 6px; font-size: 21px; }
.collab-empty-state p { margin: 0 0 20px; color: var(--text-2); font-size: 13px; }
.collab-head { display: flex; align-items: flex-end; justify-content: space-between; gap: 20px; margin-bottom: 18px; }
.collab-kicker { color: var(--text-3); font-size: 10px; font-weight: 800; letter-spacing: .08em; }
.collab-head h1 { margin: 5px 0 4px; color: var(--text); font-size: 30px; line-height: 1.2; }
.collab-head p { margin: 0; color: var(--text-2); font-size: 13px; }
.collab-head-actions { display: flex; gap: 8px; }
.create-actions { display: flex; gap: 8px; }
.create-tip { margin: 10px 0 0; color: var(--text-3); font-size: 11px; }
.team-body { display: flex; flex-direction: column; gap: 14px; }
.team-switcher {
  padding: 15px; border: 1px solid var(--border); border-radius: 14px; background: var(--card-bg);
}
.team-switcher-title { display: flex; align-items: center; justify-content: space-between; margin-bottom: 10px; }
.team-switcher-title strong { font-size: 13px; }
.team-switcher-title span { color: var(--text-3); font-size: 11px; }
.team-switcher-list {
  display: grid; grid-template-columns: repeat(auto-fill, minmax(190px, 1fr)); gap: 8px;
}
.team-option {
  display: flex; min-width: 0; align-items: center; gap: 10px; padding: 10px 11px;
  border: 1px solid var(--border); border-radius: 11px; background: var(--surface-3); color: var(--text); text-align: left; cursor: pointer;
}
.team-option:hover { border-color: var(--border-2); }
.team-option.active {
  border-color: color-mix(in srgb, var(--web-green) 45%, var(--border));
  background: color-mix(in srgb, var(--web-green) 7%, var(--card-bg));
}
.team-option-avatar {
  display: inline-flex; width: 34px; height: 34px; flex: 0 0 34px; align-items: center; justify-content: center;
  border-radius: 10px; background: #eaf0ff; color: #244f9e; font-size: 12px; font-weight: 780;
}
.team-option.active .team-option-avatar { background: #e7f4ef; color: var(--web-green); }
.team-option-copy { display: flex; min-width: 0; flex: 1; flex-direction: column; gap: 2px; }
.team-option-copy strong { overflow: hidden; font-size: 12.5px; text-overflow: ellipsis; white-space: nowrap; }
.team-option-copy small { color: var(--text-3); font-size: 10px; }
.team-option-active { color: var(--web-green); font-size: 10px; font-weight: 750; }
.team-empty {
  display: flex; min-height: 170px; flex-direction: column; align-items: center; justify-content: center; gap: 8px;
  border: 1px solid var(--border); border-radius: 14px; background: var(--card-bg); color: var(--text-3);
}
.team-empty strong { color: var(--text); font-size: 15px; }
.team-empty span { font-size: 12px; }
@media (max-width: 767px) {
  .collab-head { align-items: stretch; flex-direction: column; }
  .collab-head h1 { font-size: 26px; }
  .collab-head-actions { display: grid; grid-template-columns: 1fr 1fr; }
  .collab-head-actions :deep(.el-button) { width: 100%; margin: 0; }
  .team-switcher-list { display: flex; overflow-x: auto; padding-bottom: 2px; }
  .team-option { min-width: 190px; }
}
</style>
