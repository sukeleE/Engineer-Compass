<template>
  <view class="page-wrap honor-page">
    <view class="page-head">
      <view class="head-copy">
        <text class="eyebrow">{{ mode === 'archive' ? '荣誉档案' : '公开荣誉墙' }}</text>
        <text class="page-title">{{ mode === 'archive' ? '竞赛获奖登记与提取' : '竞赛成果与荣誉记录' }}</text>
        <text class="page-desc">{{ mode === 'archive' ? '按比赛记录奖状、成员和材料，支持快速筛选与批量导出。' : '展示已核验并允许公开的竞赛成果。' }}</text>
      </view>
      <StatusPill v-if="logged" :label="mode === 'archive' ? `${archive.list.length} 项` : `${wallList.length} 项`" tone="orange" />
    </view>

    <view v-if="logged" class="mode-switch">
      <button class="mode-item" :class="{ active: mode === 'archive' }" @click="mode = 'archive'">荣誉档案</button>
      <button class="mode-item" :class="{ active: mode === 'wall' }" @click="mode = 'wall'">公开墙</button>
    </view>

    <block v-if="mode === 'archive' && logged">
      <view class="archive-stats">
        <view class="archive-stat">
          <text>{{ archive.stats.total || 0 }}</text>
          <text>全部记录</text>
        </view>
        <view class="archive-stat ok">
          <text>{{ archive.stats.verified || 0 }}</text>
          <text>已归档</text>
        </view>
        <view class="archive-stat warn">
          <text>{{ archive.stats.incomplete || 0 }}</text>
          <text>缺奖状</text>
        </view>
        <view class="archive-stat blue">
          <text>{{ archive.stats.public || 0 }}</text>
          <text>公开展示</text>
        </view>
      </view>

      <view class="archive-actions">
        <button class="archive-primary" @click="openCreate">
          <text class="plus">＋</text>
          <text>登记获奖</text>
        </button>
        <button class="archive-secondary" :class="{ active: selecting }" @click="toggleSelectMode">
          <text>{{ selecting ? '取消选择' : '批量提取' }}</text>
        </button>
      </view>

      <view class="archive-search">
        <view class="search-mark"></view>
        <input v-model="filters.q" class="search-input" placeholder="搜索比赛、姓名、项目或证书编号" confirm-type="search" />
      </view>

      <scroll-view scroll-x class="status-chips" :show-scrollbar="false">
        <view
          v-for="item in statusOptions"
          :key="item.key"
          class="status-chip"
          :class="{ active: filters.status === item.key }"
          @click="filters.status = item.key"
        >{{ item.label }}</view>
      </scroll-view>

      <view class="filter-row">
        <picker :range="yearOptions" :value="yearIndex" @change="chooseYear">
          <view class="filter-pick">
            <text>{{ yearOptions[yearIndex] || '全部年份' }}</text>
            <text class="app-chevron down sm"></text>
          </view>
        </picker>
        <picker :range="levelOptions" :value="levelIndex" @change="chooseLevel">
          <view class="filter-pick">
            <text>{{ levelOptions[levelIndex] || '全部级别' }}</text>
            <text class="app-chevron down sm"></text>
          </view>
        </picker>
      </view>

      <text v-if="errorText" class="error-tip">{{ errorText }}</text>

      <view v-if="loading && !archive.list.length" class="state-box">
        <text>正在读取荣誉档案…</text>
      </view>

      <view v-else-if="!visibleArchive.length" class="state-box">
        <text class="state-title">{{ archive.list.length ? '当前筛选下没有记录' : '还没有荣誉档案' }}</text>
        <text class="state-copy">{{ archive.list.length ? '调整搜索条件或筛选状态。' : '登记第一项获奖，后续即可按人、比赛和年份快速提取。' }}</text>
      </view>

      <view v-else class="archive-groups">
        <view v-for="group in groupedArchive" :key="group.key" class="archive-group">
          <view class="group-head">
            <view class="group-title-wrap">
              <text class="group-year">{{ group.year }}</text>
              <text class="group-title">{{ group.event }}</text>
            </view>
            <text class="group-count">{{ group.items.length }} 项</text>
          </view>

          <view class="archive-list">
            <view v-for="item in group.items" :key="item.id" class="archive-row" @click="selecting ? toggleSelected(item.id) : openDetail(item)">
              <view v-if="selecting" class="select-box" :class="{ checked: selectedIds.includes(item.id) }">
                <text v-if="selectedIds.includes(item.id)">✓</text>
              </view>
              <image
                v-if="item.image_url"
                class="archive-thumb"
                :src="authedUrl(item.image_url)"
                mode="aspectFill"
              />
              <view v-else class="archive-thumb placeholder">荣</view>
              <view class="archive-row-main">
                <text class="archive-row-title">{{ item.title }}</text>
                <text class="archive-row-members">{{ memberSummary(item) }}</text>
                <view class="archive-row-badges">
                  <text v-if="item.award_level" class="mini-tag blue">{{ item.award_level }}</text>
                  <text v-if="item.prize_rank" class="mini-tag amber">{{ item.prize_rank }}</text>
                  <text v-if="item.award_category" class="mini-tag">{{ item.award_category }}</text>
                </view>
              </view>
              <view class="archive-row-side">
                <text class="archive-date">{{ shortDate(item.award_date) }}</text>
                <text class="archive-status" :class="statusTone(item)">{{ statusText(item) }}</text>
                <text v-if="!selecting" class="app-chevron right sm arrow"></text>
              </view>
            </view>
          </view>
        </view>
      </view>

      <view v-if="selecting" class="selection-bar">
        <text class="selection-count">已选 {{ selectedIds.length }} 项</text>
        <button class="select-action" :disabled="!selectedIds.length" @click="exportSelected('xlsx')">导出信息表</button>
        <button class="select-action primary" :disabled="!selectedIds.length" @click="exportSelected('zip')">下载奖状包</button>
      </view>
    </block>

    <block v-else>
      <scroll-view scroll-x class="wall-chips" :show-scrollbar="false">
        <view class="wall-chip" :class="{ active: !wallTag }" @click="wallTag = ''">全部</view>
        <view v-for="t in wallTags" :key="t.name" class="wall-chip" :class="{ active: wallTag === t.name }" @click="wallTag = t.name">{{ t.name }}</view>
      </scroll-view>

      <view v-if="loading && !wallList.length" class="state-box"><text>正在读取公开荣誉墙…</text></view>
      <view v-else-if="!filteredWall.length" class="state-box">
        <text class="state-title">暂无公开荣誉</text>
        <text class="state-copy">荣誉档案核验并设为公开展示后会出现在这里。</text>
      </view>

      <view v-for="h in filteredWall" :key="h.id" class="card wall-card" @click="wallCurrent = h">
        <image v-if="h.image_url" :src="absoluteUrl(h.image_url)" class="wall-img" mode="aspectFill" />
        <view v-else class="wall-img placeholder">荣</view>
        <view class="wall-card-main">
          <text class="wall-title">{{ h.title }}</text>
          <text v-if="h.event_name" class="wall-line">{{ h.competition_year ? h.competition_year + ' · ' : '' }}{{ h.event_name }}</text>
          <text v-if="h.winner" class="wall-line">获奖人：{{ h.winner }}</text>
          <view class="wall-tags">
            <text v-if="h.award_level" class="mini-tag blue">{{ h.award_level }}</text>
            <text v-if="h.prize_rank" class="mini-tag amber">{{ h.prize_rank }}</text>
          </view>
          <view class="wall-foot">
            <text>{{ h.award_date }}</text>
            <view class="wall-go">
              <text>查看详情</text>
              <text class="app-chevron right sm"></text>
            </view>
          </view>
        </view>
      </view>
    </block>

    <view v-if="detailOpen && detail" class="sheet-mask" @click="detailOpen = false">
      <view class="detail-sheet" @click.stop>
        <view class="sheet-grabber"></view>
        <view class="sheet-head">
          <view class="sheet-head-copy">
            <text class="sheet-kicker">{{ detail.event_name }} · {{ detail.competition_year || '年份未填' }}</text>
            <text class="sheet-title">{{ detail.title }}</text>
          </view>
          <button class="sheet-close" @click="detailOpen = false">×</button>
        </view>

        <scroll-view scroll-y class="sheet-scroll">
          <image
            v-if="detail.image_url"
            class="detail-image"
            :src="authedUrl(detail.image_url)"
            mode="widthFix"
            @click="openArchiveImage(detail)"
          />

          <view class="detail-badges">
            <text v-if="detail.award_level" class="mini-tag blue">{{ detail.award_level }}</text>
            <text v-if="detail.prize_rank" class="mini-tag amber">{{ detail.prize_rank }}</text>
            <text v-if="detail.award_category" class="mini-tag">{{ detail.award_category }}</text>
            <text class="mini-tag" :class="statusTone(detail)">{{ statusText(detail) }}</text>
          </view>

          <view class="detail-grid">
            <view v-if="detail.project_name" class="detail-cell full">
              <text>项目 / 作品</text>
              <text>{{ detail.project_name }}</text>
            </view>
            <view v-if="detail.award_date" class="detail-cell">
              <text>获奖日期</text>
              <text>{{ detail.award_date }}</text>
            </view>
            <view v-if="detail.issuing_org" class="detail-cell">
              <text>颁奖单位</text>
              <text>{{ detail.issuing_org }}</text>
            </view>
            <view v-if="detail.certificate_no" class="detail-cell">
              <text>证书编号</text>
              <text>{{ detail.certificate_no }}</text>
            </view>
            <view v-if="detail.team_name" class="detail-cell">
              <text>团队</text>
              <text>{{ detail.team_name }}</text>
            </view>
          </view>

          <view class="detail-section">
            <view class="detail-section-head">
              <text>获奖成员</text>
              <text>{{ (detail.members || []).length }} 人</text>
            </view>
            <view v-if="(detail.members || []).length" class="member-list">
              <view v-for="m in detail.members" :key="m.id" class="member-chip">
                <text>{{ m.name }}</text>
                <text>{{ m.role || '成员' }}</text>
              </view>
            </view>
            <text v-else class="empty-note">未登记成员</text>
          </view>

          <view class="detail-section">
            <view class="detail-section-head">
              <text>材料附件</text>
              <text>{{ (detail.files || []).length }} 份</text>
            </view>
            <view v-if="detail.can_edit" class="upload-actions">
              <button class="upload-btn primary" :disabled="!!uploading" @click="uploadMaterial('certificate')">
                {{ uploading === 'certificate' ? '上传中…' : '上传奖状' }}
              </button>
              <button class="upload-btn" :disabled="!!uploading" @click="uploadMaterial('official_list')">
                {{ uploading === 'official_list' ? '上传中…' : '上传公示/证明' }}
              </button>
            </view>
            <view v-if="(detail.files || []).length" class="file-list">
              <view v-for="f in detail.files" :key="f.id" class="file-row" @click="openDetailFile(f)">
                <text class="file-kind">{{ fileKindLabel(f.kind) }}</text>
                <text class="file-name">{{ f.orig_name }}</text>
                <button v-if="detail.can_edit" class="file-delete" @click.stop="deleteDetailFile(f)">删除</button>
              </view>
            </view>
            <text v-else class="empty-note">尚未上传奖状或证明材料</text>
          </view>

          <view v-if="detail.description" class="description-box">{{ detail.description }}</view>
        </scroll-view>

        <view v-if="detail.can_review" class="review-actions">
          <button v-if="detail.verification_status !== 'verified'" class="sheet-action primary" @click="verifyDetail">核验归档</button>
          <button class="sheet-action" @click="toggleDetailPublic">{{ detail.show_on_wall ? '移出公开墙' : '加入公开墙' }}</button>
        </view>
        <view v-if="detail.can_edit" class="detail-actions">
          <button class="sheet-action" @click="openEdit(detail)">编辑信息</button>
          <button class="sheet-action danger" @click="deleteDetail">删除记录</button>
        </view>
      </view>
    </view>

    <view v-if="formOpen" class="sheet-mask" @click="formOpen = false">
      <view class="form-sheet" @click.stop>
        <view class="sheet-grabber"></view>
        <view class="sheet-head">
          <view class="sheet-head-copy">
            <text class="sheet-kicker">{{ form.id ? '编辑获奖信息' : '登记新的获奖' }}</text>
            <text class="sheet-title">{{ form.id ? '修改荣誉档案' : '登记获奖' }}</text>
          </view>
          <button class="sheet-close" @click="formOpen = false">×</button>
        </view>

        <scroll-view scroll-y class="form-scroll">
          <view class="form-group">
            <text class="form-label">奖项名称 *</text>
            <input v-model="form.title" class="form-input" maxlength="60" placeholder="如：全国大学生电子设计竞赛一等奖" />
          </view>

          <view class="form-row">
            <view class="form-group grow">
              <text class="form-label">比赛名称 *</text>
              <input v-model="form.event_name" class="form-input" maxlength="60" placeholder="输入比赛名称" @input="form.comp_id = null" />
            </view>
            <picker :range="competitionNames" @change="chooseCompetition">
              <view class="library-btn">
                <text>竞赛库</text>
                <text class="app-chevron down sm"></text>
              </view>
            </picker>
          </view>

          <view class="form-grid">
            <view class="form-group">
              <text class="form-label">获奖年份</text>
              <input v-model="form.competition_year" class="form-input" maxlength="10" placeholder="2026" />
            </view>
            <view class="form-group">
              <text class="form-label">获奖日期 *</text>
              <picker mode="date" :value="form.award_date" @change="form.award_date = $event.detail.value">
                <view class="form-input picker-value">{{ form.award_date || '选择日期' }}</view>
              </picker>
            </view>
          </view>

          <view class="form-grid">
            <view class="form-group">
              <text class="form-label">获奖级别</text>
              <picker :range="levelChoices" @change="form.award_level = levelChoices[Number($event.detail.value)]">
                <view class="form-input picker-value">
                  <text>{{ form.award_level || '请选择' }}</text>
                  <text class="app-chevron down sm"></text>
                </view>
              </picker>
            </view>
            <view class="form-group">
              <text class="form-label">获奖等次</text>
              <picker :range="rankChoices" @change="form.prize_rank = rankChoices[Number($event.detail.value)]">
                <view class="form-input picker-value">
                  <text>{{ form.prize_rank || '请选择' }}</text>
                  <text class="app-chevron down sm"></text>
                </view>
              </picker>
            </view>
          </view>

          <view class="form-grid">
            <view class="form-group">
              <text class="form-label">获奖类型</text>
              <picker :range="categoryChoices" @change="form.award_category = categoryChoices[Number($event.detail.value)]">
                <view class="form-input picker-value">
                  <text>{{ form.award_category }}</text>
                  <text class="app-chevron down sm"></text>
                </view>
              </picker>
            </view>
            <view class="form-group">
              <text class="form-label">证书编号</text>
              <input v-model="form.certificate_no" class="form-input" maxlength="80" placeholder="可空" />
            </view>
          </view>

          <view class="form-group">
            <text class="form-label">项目 / 作品名称</text>
            <input v-model="form.project_name" class="form-input" maxlength="80" placeholder="可空" />
          </view>

          <view class="form-group">
            <text class="form-label">颁奖单位</text>
            <input v-model="form.issuing_org" class="form-input" maxlength="80" placeholder="如：中国自动化学会" />
          </view>

          <view class="form-group">
            <text class="form-label">获奖成员 *</text>
            <textarea
              v-model="form.membersText"
              class="form-textarea"
              maxlength="600"
              placeholder="每行一人，可用竖线添加身份&#10;张三|第一作者&#10;李四|队员&#10;王老师|指导教师"
            />
          </view>

          <view class="form-group">
            <text class="form-label">班级标签</text>
            <input v-model="form.classText" class="form-input" maxlength="120" placeholder="多个班级用顿号或逗号分隔" />
          </view>

          <view class="form-group">
            <text class="form-label">备注</text>
            <textarea v-model="form.description" class="form-textarea" maxlength="500" placeholder="补充获奖背景、用途或材料说明" />
          </view>

          <view v-if="currentUserAdmin" class="admin-options">
            <view class="check-row" @click="form.verified = !form.verified">
              <view class="check-box" :class="{ checked: form.verified }"><text v-if="form.verified">✓</text></view>
              <view>
                <text>直接核验归档</text>
                <text>关闭后进入待核验状态</text>
              </view>
            </view>
            <view class="check-row" @click="form.show_on_wall = !form.show_on_wall">
              <view class="check-box" :class="{ checked: form.show_on_wall }"><text v-if="form.show_on_wall">✓</text></view>
              <view>
                <text>允许公开展示</text>
                <text>核验后同步到公开荣誉墙</text>
              </view>
            </view>
          </view>
        </scroll-view>

        <button class="form-submit" :disabled="saving" @click="saveForm">{{ saving ? '保存中…' : (form.id ? '保存修改' : '登记获奖') }}</button>
      </view>
    </view>

    <view v-if="wallCurrent" class="sheet-mask" @click="wallCurrent = null">
      <view class="wall-modal" @click.stop>
        <view class="sheet-head">
          <view class="sheet-head-copy">
            <text class="sheet-kicker">荣誉记录</text>
            <text class="sheet-title">{{ wallCurrent.title }}</text>
          </view>
          <button class="sheet-close" @click="wallCurrent = null">×</button>
        </view>
        <scroll-view scroll-y class="sheet-scroll">
          <image v-if="wallCurrent.image_url" :src="absoluteUrl(wallCurrent.image_url)" class="detail-image" mode="widthFix" @click="previewWallImage(wallCurrent)" />
          <text v-if="wallCurrent.winner" class="modal-line">获奖人：{{ wallCurrent.winner }}</text>
          <text v-if="wallCurrent.event_name" class="modal-line">比赛：{{ wallCurrent.competition_year ? wallCurrent.competition_year + ' · ' : '' }}{{ wallCurrent.event_name }}</text>
          <text v-if="wallCurrent.award_level" class="modal-line">级别：{{ wallCurrent.award_level }}</text>
          <text v-if="wallCurrent.prize_rank" class="modal-line">奖等：{{ wallCurrent.prize_rank }}</text>
          <text v-if="wallCurrent.award_date" class="modal-line">获奖日期：{{ wallCurrent.award_date }}</text>
          <text v-if="wallCurrent.description" class="modal-desc">{{ wallCurrent.description }}</text>
        </scroll-view>
      </view>
    </view>
  </view>
</template>

<script setup>
import { computed, reactive, ref } from 'vue';
import { onPullDownRefresh, onShow, onShareAppMessage, onShareTimeline } from '@dcloudio/uni-app';
import { api } from '../../../utils/api.js';
import { absoluteUrl, authedUrl, previewFile, previewImages } from '../../../utils/preview.js';
import { enableShareMenu, shareApp, shareTimeline } from '../../../utils/share.js';
import { confirm, toast } from '../../../utils/guard.js';
import { chooseInvoiceFile } from '../../../utils/upload.js';
import { downloadAndOpen } from '../../../packageOps/utils/download.js';
import auth, { isLoggedIn } from '../../../utils/auth.js';
import StatusPill from '../../../components/StatusPill.vue';

const statusOptions = [
  { key: '', label: '全部' },
  { key: 'incomplete', label: '待补材料' },
  { key: 'pending', label: '待核验' },
  { key: 'verified', label: '已归档' },
  { key: 'public', label: '公开展示' },
];
const levelChoices = ['国际级', '国家级', '省级', '市级', '校级'];
const rankChoices = ['特等奖', '一等奖', '二等奖', '三等奖', '优胜奖'];
const categoryChoices = ['个人', '团队', '指导教师', '单位'];

const logged = ref(isLoggedIn());
const mode = ref(logged.value ? 'archive' : 'wall');
const loading = ref(false);
const errorText = ref('');
const archive = ref({ list: [], stats: {}, facets: { years: [], levels: [] } });
const competitions = ref([]);
const wallList = ref([]);
const wallTags = ref([]);
const wallTag = ref('');
const wallCurrent = ref(null);
const filters = reactive({ q: '', status: '', year: '', level: '' });
const selecting = ref(false);
const selectedIds = ref([]);
const detailOpen = ref(false);
const detail = ref(null);
const uploading = ref('');
const formOpen = ref(false);
const saving = ref(false);
const form = reactive({});

const currentUserAdmin = computed(() => !!auth.user?.is_admin);
const filteredWall = computed(() => (
  wallTag.value ? wallList.value.filter((h) => (h.class_tags || []).includes(wallTag.value)) : wallList.value
));
const yearOptions = computed(() => ['全部年份', ...(archive.value.facets?.years || [])]);
const levelOptions = computed(() => ['全部级别', ...(archive.value.facets?.levels || [])]);
const yearIndex = computed(() => Math.max(0, yearOptions.value.indexOf(filters.year || '全部年份')));
const levelIndex = computed(() => Math.max(0, levelOptions.value.indexOf(filters.level || '全部级别')));
const competitionNames = computed(() => competitions.value.map((c) => c.short_name || c.name));

const visibleArchive = computed(() => {
  const q = filters.q.trim().toLowerCase();
  return (archive.value.list || []).filter((h) => {
    if (filters.status === 'incomplete' && h.material_complete) return false;
    if (filters.status === 'pending' && h.verification_status !== 'pending') return false;
    if (filters.status === 'verified' && h.verification_status !== 'verified') return false;
    if (filters.status === 'public' && !(h.show_on_wall && h.verification_status === 'verified')) return false;
    if (filters.year && String(h.competition_year || '') !== filters.year) return false;
    if (filters.level && String(h.award_level || '') !== filters.level) return false;
    if (!q) return true;
    const text = [
      h.title, h.event_name, h.winner, h.project_name, h.issuing_org, h.certificate_no,
      ...(h.members || []).map((m) => `${m.name} ${m.role || ''}`),
    ].join(' ').toLowerCase();
    return text.includes(q);
  });
});

const groupedArchive = computed(() => {
  const map = new Map();
  for (const item of visibleArchive.value) {
    const year = item.competition_year || '年份未填';
    const event = item.event_name || '比赛未填';
    const key = `${year}:${event}`;
    if (!map.has(key)) map.set(key, { key, year, event, items: [] });
    map.get(key).items.push(item);
  }
  return [...map.values()];
});

function resetForm() {
  Object.assign(form, {
    id: null,
    title: '',
    comp_id: null,
    event_name: '',
    competition_year: String(new Date().getFullYear()),
    award_level: '国家级',
    prize_rank: '一等奖',
    award_category: '个人',
    project_name: '',
    issuing_org: '',
    certificate_no: '',
    award_date: new Date().toISOString().slice(0, 10),
    description: '',
    membersText: '',
    classText: '',
    verified: currentUserAdmin.value,
    show_on_wall: false,
  });
}

async function loadArchive() {
  if (!isLoggedIn()) return;
  const res = await api.honorArchive();
  archive.value = {
    list: res.list || [],
    stats: res.stats || {},
    facets: res.facets || { years: [], levels: [] },
  };
  selectedIds.value = selectedIds.value.filter((id) => archive.value.list.some((h) => h.id === id));
}

async function loadWall() {
  const [wall, tags] = await Promise.all([api.honors(), api.honorTags()]);
  wallList.value = wall.list || [];
  wallTags.value = tags || [];
}

async function load() {
  loading.value = true;
  errorText.value = '';
  logged.value = isLoggedIn();
  if (!logged.value) mode.value = 'wall';
  try {
    const tasks = [loadWall()];
    if (logged.value) {
      tasks.push(loadArchive());
      tasks.push(api.competitions().then((rows) => { competitions.value = Array.isArray(rows) ? rows : []; }));
    }
    await Promise.all(tasks);
  } catch (e) {
    errorText.value = e.message || '荣誉数据加载失败';
  } finally {
    loading.value = false;
  }
}

function chooseYear(event) {
  const value = yearOptions.value[Number(event.detail.value)];
  filters.year = value === '全部年份' ? '' : value;
}

function chooseLevel(event) {
  const value = levelOptions.value[Number(event.detail.value)];
  filters.level = value === '全部级别' ? '' : value;
}

function shortDate(value) {
  const text = String(value || '');
  return /^\d{4}-\d{2}/.test(text) ? text.slice(0, 7) : (text || '未填日期');
}

function memberSummary(item) {
  const names = (item.members || []).map((m) => m.name).filter(Boolean);
  return names.length ? names.join('、') : (item.winner || '成员未登记');
}

function statusText(item) {
  if (!item.material_complete) return '缺奖状';
  if (item.verification_status === 'pending') return '待核验';
  if (item.verification_status === 'draft') return '草稿';
  return item.show_on_wall ? '已公开' : '已归档';
}

function statusTone(item) {
  if (!item.material_complete) return 'warn';
  if (item.verification_status === 'pending') return 'blue';
  if (item.show_on_wall) return 'ok';
  return 'neutral';
}

function toggleSelectMode() {
  selecting.value = !selecting.value;
  if (!selecting.value) selectedIds.value = [];
}

function toggleSelected(id) {
  selectedIds.value = selectedIds.value.includes(id)
    ? selectedIds.value.filter((item) => item !== id)
    : [...selectedIds.value, id];
}

function openDetail(item) {
  detail.value = item;
  detailOpen.value = true;
}

function openArchiveImage(item) {
  if (item?.image_url) previewImages([absoluteUrl(item.image_url)]);
}

function previewWallImage(item) {
  if (item?.image_url) previewImages([absoluteUrl(item.image_url)]);
}

function openDetailFile(file) {
  if (!file) return;
  if (String(file.mime || '').startsWith('image/')) previewImages([absoluteUrl(file.url)]);
  else previewFile(file.url, file.orig_name);
}

function fileKindLabel(kind) {
  return {
    certificate: '奖状',
    official_list: '公示',
    score: '成绩',
    support: '证明',
    other: '材料',
  }[kind] || '材料';
}

function syncDetail(id) {
  const hit = archive.value.list.find((item) => Number(item.id) === Number(id));
  if (hit) detail.value = hit;
}

async function exportSelected(format) {
  if (!selectedIds.value.length) return toast('请先选择要提取的记录');
  try {
    if (format === 'zip') {
      await downloadAndOpen(api.honorArchiveExportZipUrl(selectedIds.value), '荣誉档案.zip');
    } else {
      await downloadAndOpen(api.honorArchiveExportXlsxUrl(selectedIds.value), '荣誉档案.xlsx');
    }
  } catch (e) { /* 下载方法已提示 */ }
}

function openCreate() {
  resetForm();
  formOpen.value = true;
}

function openEdit(item) {
  detailOpen.value = false;
  Object.assign(form, {
    id: item.id,
    title: item.title || '',
    comp_id: item.comp_id || null,
    event_name: item.event_name || '',
    competition_year: item.competition_year || '',
    award_level: item.award_level || '国家级',
    prize_rank: item.prize_rank || '一等奖',
    award_category: item.award_category || '个人',
    project_name: item.project_name || '',
    issuing_org: item.issuing_org || '',
    certificate_no: item.certificate_no || '',
    award_date: item.award_date || '',
    description: item.description || '',
    membersText: (item.members || []).map((m) => `${m.name}${m.role ? '|' + m.role : ''}`).join('\n'),
    classText: (item.class_tags || []).join('、'),
    verified: item.verification_status === 'verified',
    show_on_wall: !!item.show_on_wall,
  });
  formOpen.value = true;
}

function chooseCompetition(event) {
  const comp = competitions.value[Number(event.detail.value)];
  if (!comp) return;
  form.comp_id = comp.id;
  form.event_name = comp.short_name || comp.name;
}

function parseMembers(text) {
  return String(text || '').split(/\n+/).map((line, index) => {
    const parts = line.split(/[|｜]/);
    return {
      name: String(parts[0] || '').trim(),
      role: String(parts[1] || (index === 0 ? '第一作者' : '成员')).trim(),
    };
  }).filter((item) => item.name);
}

async function saveForm() {
  if (saving.value) return;
  const members = parseMembers(form.membersText);
  if (!form.title.trim()) return toast('请填写奖项名称');
  if (!form.event_name.trim()) return toast('请填写比赛名称');
  if (!form.award_date) return toast('请选择获奖日期');
  if (!members.length) return toast('至少添加一名获奖成员');
  const body = {
    title: form.title.trim(),
    comp_id: form.comp_id || undefined,
    event_name: form.event_name.trim(),
    competition_year: form.competition_year.trim(),
    award_level: form.award_level,
    prize_rank: form.prize_rank,
    award_category: form.award_category,
    project_name: form.project_name.trim(),
    issuing_org: form.issuing_org.trim(),
    certificate_no: form.certificate_no.trim(),
    award_date: form.award_date,
    description: form.description.trim(),
    members,
    class_tags: form.classText.split(/[、,，;；\s]+/).map((x) => x.trim()).filter(Boolean).slice(0, 6),
  };
  if (currentUserAdmin.value) {
    body.verification_status = form.verified ? 'verified' : 'pending';
    body.show_on_wall = form.show_on_wall ? 1 : 0;
  }
  saving.value = true;
  try {
    const res = form.id
      ? await api.honorArchiveUpdate(form.id, body)
      : await api.honorArchiveCreate(body);
    const id = form.id || res.id;
    formOpen.value = false;
    await Promise.all([loadArchive(), loadWall()]);
    const item = archive.value.list.find((row) => Number(row.id) === Number(id));
    if (item) openDetail(item);
    toast(form.id ? '荣誉档案已更新' : '荣誉已登记，可继续上传奖状', 'success');
  } catch (e) { /* request 已提示 */ } finally {
    saving.value = false;
  }
}

async function uploadMaterial(kind) {
  if (!detail.value?.can_edit || uploading.value) return;
  try {
    const file = await chooseInvoiceFile();
    uploading.value = kind;
    const res = await api.honorArchiveUpload(detail.value.id, file.filePath, kind);
    await loadArchive();
    detail.value = res.item || archive.value.list.find((x) => x.id === detail.value.id);
    toast('材料已上传', 'success');
  } catch (e) {
    if (e?.errMsg && String(e.errMsg).includes('cancel')) return;
  } finally {
    uploading.value = '';
  }
}

async function deleteDetailFile(file) {
  if (!detail.value) return;
  if (!(await confirm(`删除材料「${file.orig_name}」？`, '删除材料'))) return;
  try {
    const res = await api.honorArchiveFileDelete(detail.value.id, file.id);
    await loadArchive();
    detail.value = res.item || archive.value.list.find((x) => x.id === detail.value.id);
    toast('材料已删除', 'success');
  } catch (e) { /* handled */ }
}

async function verifyDetail() {
  if (!detail.value) return;
  try {
    await api.honorArchiveUpdate(detail.value.id, { verification_status: 'verified' });
    await Promise.all([loadArchive(), loadWall()]);
    syncDetail(detail.value.id);
    toast('已核验归档', 'success');
  } catch (e) { /* handled */ }
}

async function toggleDetailPublic() {
  if (!detail.value) return;
  const next = !detail.value.show_on_wall;
  try {
    await api.honorArchiveUpdate(detail.value.id, { show_on_wall: next ? 1 : 0 });
    await Promise.all([loadArchive(), loadWall()]);
    syncDetail(detail.value.id);
    toast(next ? '已加入公开荣誉墙' : '已移出公开荣誉墙', 'success');
  } catch (e) { /* handled */ }
}

async function deleteDetail() {
  if (!detail.value) return;
  if (!(await confirm(`删除「${detail.value.title}」及其全部材料？不可恢复。`, '删除荣誉记录'))) return;
  try {
    await api.honorArchiveDelete(detail.value.id);
    detailOpen.value = false;
    await Promise.all([loadArchive(), loadWall()]);
    toast('荣誉记录已删除', 'success');
  } catch (e) { /* handled */ }
}

onShow(() => {
  enableShareMenu();
  load();
});

onPullDownRefresh(async () => {
  await load();
  uni.stopPullDownRefresh();
});

onShareAppMessage(() => shareApp({ title: '荣誉档案｜工科竞赛助手', path: '/packageShare/pages/honor/main' }));
onShareTimeline(() => shareTimeline({ title: '荣誉档案｜工科竞赛助手' }));
</script>

<style lang="scss" scoped>
.honor-page { padding-bottom: calc(180rpx + env(safe-area-inset-bottom)); }
.page-head { display: flex; align-items: flex-end; justify-content: space-between; gap: 16rpx; padding: 8rpx 2rpx 18rpx; }
.head-copy { min-width: 0; flex: 1; }
.eyebrow { display: block; color: #9d551c; font-size: 19rpx; font-weight: 750; }
.page-title { display: block; margin-top: 6rpx; color: #172033; font-size: 36rpx; font-weight: 800; line-height: 1.3; }
.page-desc { display: block; margin-top: 8rpx; color: #687386; font-size: 20rpx; line-height: 1.55; }

.mode-switch { display: grid; grid-template-columns: 1fr 1fr; gap: 6rpx; height: 74rpx; margin-bottom: 16rpx; padding: 6rpx; box-sizing: border-box; border-radius: 18rpx; background: #e7ebf1; }
.mode-item { height: auto; margin: 0; padding: 0; border: 0; border-radius: 13rpx; background: transparent; color: #687386; font-size: 21rpx; font-weight: 650; }
.mode-item.active { background: #ffffff; color: #172033; box-shadow: 0 2rpx 9rpx rgba(23, 32, 51, .08); }
.mode-item::after, .archive-primary::after, .archive-secondary::after, .upload-btn::after, .sheet-action::after, .form-submit::after, .select-action::after, .sheet-close::after, .file-delete::after { border: 0; }

.archive-stats { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 9rpx; }
.archive-stat { padding: 16rpx 6rpx; border: 1rpx solid #e2e7ee; border-radius: 12rpx; background: #ffffff; text-align: center; }
.archive-stat text:first-child { display: block; color: #172033; font-size: 28rpx; font-weight: 780; line-height: 1.2; }
.archive-stat text:last-child { display: block; margin-top: 5rpx; color: #758093; font-size: 16rpx; }
.archive-stat.ok text:first-child { color: #16836b; }
.archive-stat.warn text:first-child { color: #b46b16; }
.archive-stat.blue text:first-child { color: #244f9e; }

.archive-actions { display: grid; grid-template-columns: 1.25fr 1fr; gap: 10rpx; margin-top: 14rpx; }
.archive-primary, .archive-secondary { display: flex; height: 66rpx; align-items: center; justify-content: center; gap: 5rpx; margin: 0; padding: 0 14rpx; border-radius: 11rpx; font-size: 20rpx; font-weight: 700; line-height: 1; }
.archive-primary { border: 0; background: #172033; color: #ffffff; }
.archive-secondary { border: 1rpx solid #dce1e8; background: #ffffff; color: #435065; }
.archive-secondary.active { border-color: #91ade8; background: #edf2ff; color: #244f9e; }
.plus { font-size: 24rpx; font-weight: 500; }

.archive-search { display: flex; height: 72rpx; align-items: center; gap: 10rpx; margin-top: 14rpx; padding: 0 16rpx; border: 1rpx solid #dfe4eb; border-radius: 12rpx; background: #ffffff; }
.search-mark { width: 20rpx; height: 20rpx; border: 2.5rpx solid #8a94a3; border-radius: 50%; }
.search-input { min-width: 0; flex: 1; color: #172033; font-size: 21rpx; }
.status-chips, .wall-chips { white-space: nowrap; margin: 12rpx -28rpx 0; }
.status-chip, .wall-chip { display: inline-flex; height: 54rpx; align-items: center; padding: 0 18rpx; margin-right: 8rpx; border: 1rpx solid #dfe4eb; border-radius: 999rpx; background: #ffffff; color: #5f6a7d; font-size: 19rpx; }
.status-chip:first-child, .wall-chip:first-child { margin-left: 28rpx; }
.status-chip.active, .wall-chip.active { border-color: #e2b98e; background: #fff1e4; color: #9d551c; font-weight: 700; }
.filter-row { display: grid; grid-template-columns: 1fr 1fr; gap: 9rpx; margin-top: 10rpx; }
.filter-pick { display: flex; height: 58rpx; align-items: center; justify-content: space-between; gap: 8rpx; padding: 0 14rpx; border: 1rpx solid #e2e7ee; border-radius: 10rpx; background: #ffffff; color: #586376; font-size: 19rpx; }

.error-tip { display: block; margin-top: 12rpx; color: #a33a35; font-size: 20rpx; }
.state-box { margin-top: 18rpx; padding: 62rpx 28rpx; border: 1rpx solid #e2e7ee; border-radius: 14rpx; background: #ffffff; text-align: center; }
.state-title, .state-copy { display: block; }
.state-title { color: #283347; font-size: 24rpx; font-weight: 750; }
.state-copy { margin-top: 7rpx; color: #758093; font-size: 19rpx; line-height: 1.5; }

.archive-groups { margin-top: 18rpx; }
.archive-group { margin-top: 20rpx; }
.archive-group:first-child { margin-top: 0; }
.group-head { display: flex; align-items: center; justify-content: space-between; gap: 12rpx; margin-bottom: 8rpx; padding: 0 2rpx; }
.group-title-wrap { display: flex; min-width: 0; align-items: center; gap: 9rpx; }
.group-year { padding: 4rpx 8rpx; border-radius: 6rpx; background: #172033; color: #ffffff; font-size: 17rpx; font-weight: 700; }
.group-title { overflow: hidden; color: #283347; font-size: 23rpx; font-weight: 750; text-overflow: ellipsis; white-space: nowrap; }
.group-count { flex: 0 0 auto; color: #8a94a3; font-size: 17rpx; }
.archive-list { overflow: hidden; border: 1rpx solid #e2e7ee; border-radius: 14rpx; background: #ffffff; }
.archive-row { display: flex; min-height: 96rpx; align-items: center; gap: 11rpx; padding: 12rpx 12rpx; border-top: 1rpx solid #edf0f4; background: #ffffff; }
.archive-row:first-child { border-top: 0; }
.select-box { display: flex; width: 32rpx; height: 32rpx; flex: 0 0 32rpx; align-items: center; justify-content: center; border: 2rpx solid #b7c0cd; border-radius: 8rpx; color: #ffffff; font-size: 18rpx; }
.select-box.checked { border-color: #16836b; background: #16836b; }
.archive-thumb { width: 68rpx; height: 68rpx; flex: 0 0 68rpx; border-radius: 10rpx; background: #eef1f5; }
.archive-thumb.placeholder { display: flex; align-items: center; justify-content: center; background: #fff1e4; color: #9d551c; font-size: 24rpx; font-weight: 800; }
.archive-row-main { display: flex; min-width: 0; flex: 1; flex-direction: column; gap: 4rpx; }
.archive-row-title { overflow: hidden; color: #172033; font-size: 21rpx; font-weight: 700; line-height: 1.4; text-overflow: ellipsis; white-space: nowrap; }
.archive-row-members { overflow: hidden; color: #687386; font-size: 17rpx; line-height: 1.4; text-overflow: ellipsis; white-space: nowrap; }
.archive-row-badges { display: flex; flex-wrap: wrap; gap: 5rpx; }
.mini-tag { padding: 3rpx 7rpx; border-radius: 5rpx; background: #eef1f5; color: #687386; font-size: 14rpx; font-weight: 700; line-height: 1.35; }
.mini-tag.blue { background: #eaf0ff; color: #244f9e; }
.mini-tag.amber { background: #fff1e4; color: #9d551c; }
.mini-tag.ok { background: #e8f4f0; color: #126b58; }
.mini-tag.warn { background: #fff1e4; color: #9d551c; }
.mini-tag.neutral { background: #eef1f5; color: #687386; }
.archive-row-side { display: flex; min-width: 68rpx; flex: 0 0 auto; flex-direction: column; align-items: flex-end; gap: 5rpx; }
.archive-date { color: #8a94a3; font-size: 15rpx; white-space: nowrap; }
.archive-status { font-size: 15rpx; font-weight: 700; white-space: nowrap; }
.archive-status.ok { color: #16836b; }
.archive-status.warn { color: #b46b16; }
.archive-status.blue { color: #244f9e; }
.archive-status.neutral { color: #758093; }
.archive-row-side .arrow { color: #a3abb7; }

.selection-bar { position: fixed; z-index: 30; left: 20rpx; right: 20rpx; bottom: calc(22rpx + env(safe-area-inset-bottom)); display: grid; grid-template-columns: auto 1fr 1.2fr; align-items: center; gap: 8rpx; padding: 10rpx 12rpx; border: 1rpx solid #d9e0ea; border-radius: 16rpx; background: rgba(255, 255, 255, .96); box-shadow: 0 12rpx 32rpx rgba(23, 32, 51, .16); }
.selection-count { padding: 0 6rpx; color: #435065; font-size: 18rpx; font-weight: 700; white-space: nowrap; }
.select-action { height: 58rpx; margin: 0; padding: 0 10rpx; border: 1rpx solid #dce1e8; border-radius: 10rpx; background: #ffffff; color: #435065; font-size: 17rpx; font-weight: 700; line-height: 1; }
.select-action.primary { border-color: #172033; background: #172033; color: #ffffff; }
.select-action[disabled] { opacity: .45; }

.wall-card { display: flex; gap: 14rpx; margin-top: 12rpx; padding: 16rpx; }
.wall-img { width: 150rpx; height: 150rpx; flex: 0 0 150rpx; border-radius: 10rpx; background: #eef1f5; }
.wall-img.placeholder { display: flex; align-items: center; justify-content: center; background: #fff1e4; color: #9d551c; font-size: 34rpx; font-weight: 800; }
.wall-card-main { display: flex; min-width: 0; flex: 1; flex-direction: column; }
.wall-title { color: #172033; font-size: 24rpx; font-weight: 750; line-height: 1.45; }
.wall-line { margin-top: 5rpx; color: #687386; font-size: 18rpx; line-height: 1.45; }
.wall-tags { display: flex; flex-wrap: wrap; gap: 6rpx; margin-top: 7rpx; }
.wall-foot { display: flex; align-items: center; justify-content: space-between; gap: 8rpx; margin-top: auto; color: #8a94a3; font-size: 16rpx; }
.wall-go { display: inline-flex; align-items: center; gap: 4rpx; color: #244f9e; font-weight: 650; }

.sheet-mask { position: fixed; inset: 0; z-index: 200; display: flex; align-items: flex-end; background: rgba(17, 24, 39, .48); }
.detail-sheet, .form-sheet, .wall-modal { width: 100%; max-height: 88vh; box-sizing: border-box; display: flex; flex-direction: column; padding: 12rpx 28rpx calc(26rpx + env(safe-area-inset-bottom)); border-radius: 28rpx 28rpx 0 0; background: #ffffff; }
.detail-sheet, .form-sheet { height: 88vh; max-height: 88vh; }
.wall-modal { padding-top: 22rpx; }
.sheet-grabber { width: 68rpx; height: 7rpx; flex: 0 0 7rpx; margin: 0 auto 20rpx; border-radius: 99rpx; background: #d9dee6; }
.sheet-head { display: flex; flex: 0 0 auto; align-items: flex-start; justify-content: space-between; gap: 16rpx; margin-bottom: 14rpx; }
.sheet-head-copy { min-width: 0; flex: 1; }
.sheet-kicker { display: block; color: #758093; font-size: 17rpx; font-weight: 650; }
.sheet-title { display: block; margin-top: 4rpx; color: #172033; font-size: 29rpx; font-weight: 780; line-height: 1.4; }
.sheet-close { display: flex; width: 52rpx; height: 52rpx; flex: 0 0 52rpx; align-items: center; justify-content: center; margin: 0; padding: 0; border: 0; border-radius: 50%; background: #eef1f5; color: #4f5a6c; font-size: 28rpx; line-height: 1; }
.sheet-scroll, .form-scroll { height: 0; min-height: 0; flex: 1; }
.detail-image { width: 100%; margin-bottom: 14rpx; border-radius: 10rpx; background: #f4f6f8; }
.detail-badges { display: flex; flex-wrap: wrap; gap: 6rpx; margin-bottom: 12rpx; }
.detail-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 9rpx; }
.detail-cell { padding: 11rpx 12rpx; border-radius: 9rpx; background: #f6f8fa; }
.detail-cell.full { grid-column: 1 / -1; }
.detail-cell text:first-child { display: block; color: #8a94a3; font-size: 15rpx; }
.detail-cell text:last-child { display: block; margin-top: 4rpx; color: #303a4b; font-size: 19rpx; line-height: 1.45; word-break: break-all; }
.detail-section { margin-top: 16rpx; padding-top: 14rpx; border-top: 1rpx solid #edf0f4; }
.detail-section-head { display: flex; align-items: center; justify-content: space-between; gap: 10rpx; margin-bottom: 9rpx; color: #435065; font-size: 19rpx; font-weight: 700; }
.detail-section-head text:last-child { color: #8a94a3; font-size: 16rpx; font-weight: 500; }
.member-list { display: flex; flex-wrap: wrap; gap: 7rpx; }
.member-chip { display: inline-flex; align-items: center; gap: 6rpx; padding: 7rpx 10rpx; border-radius: 8rpx; background: #edf2ff; color: #244f9e; font-size: 18rpx; }
.member-chip text:last-child { color: #6f7fa3; font-size: 15rpx; }
.upload-actions { display: grid; grid-template-columns: 1fr 1fr; gap: 8rpx; margin-bottom: 9rpx; }
.upload-btn { height: 58rpx; margin: 0; padding: 0 10rpx; border: 1rpx solid #dce1e8; border-radius: 9rpx; background: #ffffff; color: #435065; font-size: 18rpx; font-weight: 650; line-height: 1; }
.upload-btn.primary { border-color: #172033; background: #172033; color: #ffffff; }
.file-list { overflow: hidden; border: 1rpx solid #e5e9ef; border-radius: 9rpx; }
.file-row { display: flex; min-height: 60rpx; align-items: center; gap: 8rpx; padding: 8rpx 10rpx; border-top: 1rpx solid #edf0f4; }
.file-row:first-child { border-top: 0; }
.file-kind { padding: 3rpx 6rpx; border-radius: 5rpx; background: #eaf0ff; color: #244f9e; font-size: 14rpx; font-weight: 700; }
.file-name { overflow: hidden; min-width: 0; flex: 1; color: #435065; font-size: 18rpx; text-overflow: ellipsis; white-space: nowrap; }
.file-delete { display: flex; min-height: 40rpx; align-items: center; margin: 0; padding: 0 4rpx; border: 0; background: transparent; color: #a33a35; font-size: 16rpx; }
.empty-note { display: block; padding: 12rpx 0; color: #8a94a3; font-size: 18rpx; }
.description-box { margin-top: 16rpx; padding: 14rpx; border-radius: 10rpx; background: #f6f8fa; color: #4f5a6c; font-size: 19rpx; line-height: 1.6; }
.review-actions, .detail-actions { display: grid; grid-template-columns: 1fr 1fr; gap: 9rpx; flex: 0 0 auto; margin-top: 12rpx; }
.sheet-action { height: 62rpx; margin: 0; padding: 0 10rpx; border: 1rpx solid #dce1e8; border-radius: 10rpx; background: #ffffff; color: #435065; font-size: 19rpx; font-weight: 700; line-height: 1; }
.sheet-action.primary { border-color: #172033; background: #172033; color: #ffffff; }
.sheet-action.danger { border-color: #efd4d1; background: #fdf6f5; color: #a33a35; }

.form-group { margin-bottom: 13rpx; }
.form-label { display: block; margin-bottom: 6rpx; color: #586376; font-size: 18rpx; font-weight: 650; }
.form-input, .form-textarea, .library-btn { box-sizing: border-box; width: 100%; border: 1rpx solid #dfe4eb; border-radius: 10rpx; background: #f8fafc; color: #172033; font-size: 21rpx; }
.form-input { display: flex; height: 72rpx; align-items: center; padding: 0 15rpx; }
.form-textarea { min-height: 118rpx; padding: 12rpx 15rpx; line-height: 1.55; }
.form-row { display: flex; align-items: flex-end; gap: 8rpx; }
.form-row .grow { min-width: 0; flex: 1; }
.library-btn { display: flex; height: 72rpx; align-items: center; justify-content: center; gap: 5rpx; padding: 0 13rpx; color: #244f9e; font-size: 18rpx; font-weight: 650; white-space: nowrap; }
.form-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 9rpx; }
.picker-value { display: flex; align-items: center; justify-content: space-between; gap: 7rpx; }
.admin-options { margin-top: 6rpx; padding: 4rpx 0 10rpx; }
.check-row { display: flex; align-items: center; gap: 11rpx; padding: 10rpx 0; }
.check-box { display: flex; width: 32rpx; height: 32rpx; flex: 0 0 32rpx; align-items: center; justify-content: center; border: 2rpx solid #b7c0cd; border-radius: 8rpx; color: #ffffff; font-size: 18rpx; }
.check-box.checked { border-color: #16836b; background: #16836b; }
.check-row > view:last-child { display: flex; flex-direction: column; gap: 2rpx; }
.check-row > view:last-child text:first-child { color: #303a4b; font-size: 20rpx; font-weight: 650; }
.check-row > view:last-child text:last-child { color: #8a94a3; font-size: 16rpx; }
.form-submit { height: 72rpx; flex: 0 0 72rpx; margin: 12rpx 0 0; border: 0; border-radius: 11rpx; background: #172033; color: #ffffff; font-size: 22rpx; font-weight: 750; line-height: 1; }
.form-submit[disabled] { opacity: .55; }
.modal-line { display: block; margin-bottom: 9rpx; color: #435065; font-size: 20rpx; line-height: 1.5; }
.modal-desc { display: block; margin-top: 10rpx; padding: 14rpx; border-radius: 10rpx; background: #f6f8fa; color: #4f5a6c; font-size: 20rpx; line-height: 1.65; }
</style>
