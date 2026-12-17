<template>
  <!-- 借用记录管理：嵌入资源预约大厅的权限 tab（需「借用记录」权限）。跨项目聚合 + 导出 -->
  <div class="recs-wrap">
    <!-- 统计（不受下方筛选影响） -->
    <div class="stat-cards rec-stats">
      <div class="stat-card primary">
        <span class="sc-label">累计记录</span>
        <b class="sc-num">{{ stats.total }}</b><span class="sc-unit">条</span>
      </div>
      <div class="stat-card warn">
        <span class="sc-label">当前使用中</span>
        <b class="sc-num">{{ stats.active }}</b><span class="sc-unit">条</span>
      </div>
      <div class="stat-card ok">
        <span class="sc-label">预约使用</span>
        <b class="sc-num">{{ stats.scheduled }}</b><span class="sc-unit">条</span>
      </div>
      <div class="stat-card ok">
        <span class="sc-label">临时借用</span>
        <b class="sc-num">{{ stats.temporary }}</b><span class="sc-unit">条</span>
      </div>
      <div class="stat-card">
        <span class="sc-label">涉及学生</span>
        <b class="sc-num">{{ stats.people }}</b><span class="sc-unit">人</span>
      </div>
    </div>

    <div class="card">
      <div class="filter-bar">
        <el-select v-model="f.project_id" placeholder="全部项目" clearable filterable style="width: 170px" @change="load">
          <el-option v-for="p in projectOptions" :key="p.id" :value="p.id" :label="p.name" />
        </el-select>
        <el-select v-model="f.mode" placeholder="全部方式" clearable style="width: 128px" @change="load">
          <el-option value="scheduled" label="预约使用" />
          <el-option value="temporary" label="临时借用" />
        </el-select>
        <el-select v-model="f.status" placeholder="全部状态" clearable style="width: 118px" @change="load">
          <el-option v-for="(m, k) in STATUS_META" :key="k" :value="k" :label="m.label" />
        </el-select>
        <el-date-picker v-model="range" type="daterange" range-separator="至" start-placeholder="开始日期"
          end-placeholder="结束日期" value-format="YYYY-MM-DD" style="width: 250px" @change="load" />
        <el-input v-model="f.q" placeholder="编号 / 资源 / 姓名 / 学号 / 项目 / 用途" clearable style="width: 260px"
          @keyup.enter="load" @clear="load" />
        <el-button @click="load">查询</el-button>
        <el-button @click="resetFilter">重置</el-button>
        <span class="spacer"></span>
        <el-button type="primary" plain size="small" :loading="exporting" @click="doExport"><Download :size="14" />导出 Excel</el-button>
      </div>

      <div v-loading="loading">
        <!-- 宽屏表格 -->
        <div class="table-scroll rec-table-wrap">
          <table v-if="records.length" class="rq-table">
            <thead>
              <tr>
                <th>照片</th><th>所属项目</th><th>使用方式</th><th>资源 / 物品</th><th>姓名</th><th>学号</th>
                <th>使用时间</th><th>归还时间</th><th>状态</th><th></th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="b in records" :key="b.id">
                <td>
                  <img v-if="b.item_thumb" :src="b.item_thumb" class="rec-thumb" alt="借用照片" @click="viewPhoto(b)" />
                  <span v-else class="rec-thumb ph"><Camera v-if="b.has_image" :size="16" /><template v-else>—</template></span>
                </td>
                <td class="dim">{{ b.project_name || '—' }}</td>
                <td>
                  <el-tag :type="b.usage_type === 'temporary' ? 'warning' : 'primary'" size="small" effect="plain">
                    {{ b.usage_type === 'temporary' ? '临时借用' : '预约使用' }}
                  </el-tag>
                  <span v-if="b.item_kind" class="rec-legacy">拍照登记</span>
                </td>
                <td>
                  <b>{{ b.item_name || '—' }}</b>
                  <span v-if="b.is_space" class="rec-sub">空间</span>
                </td>
                <td>{{ b.booker_name || '—' }}</td>
                <td class="dim">{{ b.booker_student_no || '未填' }}</td>
                <td class="dim">
                  <template v-if="b.usage_type === 'temporary'">{{ b.start_time }}</template>
                  <template v-else>{{ b.start_time }}<br />～ {{ b.end_time }}</template>
                </td>
                <td class="dim">{{ b.return_time || '—' }}</td>
                <td>
                  <el-tag :type="STATUS_META[b.status]?.type || 'info'" size="small">
                    {{ STATUS_META[b.status]?.label || b.status }}
                  </el-tag>
                </td>
                <td>
                  <el-button v-if="b.has_image" link type="primary" size="small" @click="viewPhoto(b)">查看照片</el-button>
                </td>
              </tr>
            </tbody>
          </table>
        </div>

        <!-- 窄屏卡片 -->
        <div class="rec-cards">
          <div v-for="b in records" :key="b.id" class="rec-card">
            <img v-if="b.item_thumb" :src="b.item_thumb" class="rec-card-thumb" alt="借用照片" @click="viewPhoto(b)" />
            <span v-else class="rec-card-thumb ph"><Building2 v-if="b.kind === 'room'" :size="20" /><Package v-else :size="20" /></span>
            <div class="rec-card-main">
              <div class="rc-line">
                <b>{{ b.item_name || '—' }}</b>
                <el-tag :type="STATUS_META[b.status]?.type || 'info'" size="small">
                  {{ STATUS_META[b.status]?.label || b.status }}
                </el-tag>
              </div>
              <div class="rc-sub">
                {{ b.usage_type === 'temporary' ? '临时借用' : '预约使用' }} · {{ b.project_name || '—' }}
              </div>
              <div class="rc-sub">{{ b.booker_name || '—' }} {{ b.booker_student_no || '未填学号' }}</div>
              <div class="rc-sub">
                {{ b.usage_type === 'temporary' ? `借用于 ${b.start_time}` : `${b.start_time} ~ ${b.end_time}` }}
              </div>
              <div v-if="b.return_time" class="rc-sub">归还于 {{ b.return_time }}</div>
            </div>
          </div>
        </div>

        <div v-if="!records.length && !loading" class="empty-wrap">
          <el-empty description="没有符合条件的借用记录" :image-size="80" />
        </div>
      </div>

      <p v-if="matched > records.length" class="rec-note">
        共 {{ matched }} 条，页面只显示最近 {{ records.length }} 条；导出会包含当前筛选下的全部记录（上限 5000 条）。
      </p>
      <p class="rec-note">照片不写进表格（原图较大），需要时点缩略图查看。</p>
    </div>
  </div>
</template>

<script setup>
import { ref, reactive, onMounted } from 'vue';
import { ElMessage } from 'element-plus';
import { Building2, Camera, Download, Package } from '@lucide/vue';
import { api } from '../../api.js';
import { STATUS_META } from '../../utils/booking.js';
import { openImage } from '../../utils/imageViewer.js';

const loading = ref(false);
const exporting = ref(false);
const records = ref([]);
const matched = ref(0);
const projectOptions = ref([]);
const stats = reactive({ total: 0, active: 0, scheduled: 0, temporary: 0, people: 0 });
const f = reactive({ project_id: null, mode: '', status: '', q: '' });
const range = ref(null);

function params() {
  const p = {};
  if (f.project_id) p.project_id = f.project_id;
  if (f.mode) p.mode = f.mode;
  if (f.status) p.status = f.status;
  if (f.q.trim()) p.q = f.q.trim();
  if (range.value?.length === 2) { p.from = range.value[0]; p.to = range.value[1]; }
  return p;
}

async function load() {
  loading.value = true;
  try {
    const d = await api.bookingBorrowRecords(params());
    records.value = d.records || [];
    matched.value = d.matched || 0;
    Object.assign(stats, d.stats || {});
  } catch (e) {
    ElMessage.error(e.message);
  } finally {
    loading.value = false;
  }
}

function resetFilter() {
  f.project_id = null;
  f.mode = '';
  f.status = '';
  f.q = '';
  range.value = null;
  load();
}

async function doExport() {
  exporting.value = true;
  try {
    const { blob, name } = await api.bookingBorrowExport(params());
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = name;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 4000);
    ElMessage.success('已导出 Excel');
  } catch (e) {
    ElMessage.error(e.message);
  } finally {
    exporting.value = false;
  }
}

// 列表只带缩略图；点开单条再取原图（避免几十 MB 的 dataURL 一次传下来）
async function viewPhoto(b) {
  if (!b.has_image) return ElMessage.info('这条登记没有照片');
  try {
    const { booking } = await api.bookingDetail(b.id);
    if (booking?.item_image) openImage(booking.item_image, b.item_name || '借用照片');
    else ElMessage.info('这条登记没有照片');
  } catch (e) {
    ElMessage.error(e.message);
  }
}

onMounted(async () => {
  // 项目下拉：大厅可见项目即可（关闭项目记录仍会出现在列表里，只是不能按它筛选）
  try {
    const d = await api.bookingProjects('all');
    projectOptions.value = d.projects;
  } catch { /* 下拉留空不影响记录查看 */ }
  load();
});
</script>

<style lang="scss" scoped>
.recs-wrap { padding-bottom: 10px; }
.rec-stats { grid-template-columns: repeat(5, 1fr); }
.rec-table-wrap { display: block; }
.rec-cards { display: none; }
.rec-thumb {
  width: 38px; height: 38px; border-radius: 8px; object-fit: cover;
  border: 1px solid var(--border); cursor: zoom-in;
  display: inline-flex; align-items: center; justify-content: center;
  &.ph { cursor: default; background: var(--surface-2); color: var(--text-3); }
}
.rec-card { display: flex; gap: 10px; padding: 10px 0; border-bottom: 1px solid var(--border);
  &:last-child { border-bottom: 0; }
}
.rec-card-thumb {
  width: 54px; height: 54px; flex: none; border-radius: 10px; object-fit: cover;
  border: 1px solid var(--border); cursor: zoom-in;
  &.ph {
    display: inline-flex; align-items: center; justify-content: center;
    background: var(--surface-2); cursor: default;
  }
}
.rec-card-main { min-width: 0; flex: 1; }
.rc-line { display: flex; align-items: center; justify-content: space-between; gap: 8px; font-size: 14px; }
.rc-sub { font-size: 12.5px; color: var(--text-2); margin-top: 3px; }
.rec-legacy, .rec-sub { margin-left: 5px; color: var(--text-3); font-size: 11px; }
.rec-note { margin: 8px 0 0; font-size: 11.5px; color: var(--text-3); }

@media (max-width: 768px) {
  .rec-stats { grid-template-columns: repeat(2, 1fr); }
  .rec-table-wrap { display: none; }
  .rec-cards { display: block; }
  .filter-bar :deep(.el-date-editor) { width: 100% !important; }
  .filter-bar :deep(.el-input), .filter-bar :deep(.el-select) { width: 100% !important; }
}
</style>
