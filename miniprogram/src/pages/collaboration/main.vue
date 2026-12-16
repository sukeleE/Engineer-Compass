<template>
  <view class="v2-page custom-nav collab-page">
    <AppHeader title="协作" :inline-actions="true" :message-first="true">
      <template #copy-extra>
        <button class="collab-context" @click="openTeamSwitch">
          <view class="collab-context-dot"></view>
          <text class="collab-context-text">{{ headerContext }}</text>
          <view class="collab-context-chevron app-chevron down sm"></view>
        </button>
      </template>
      <template #action>
        <button class="collab-header-action" @click="openPrimaryAction">{{ primaryActionLabel }}</button>
      </template>
    </AppHeader>

    <view v-if="!loggedIn" class="collab-empty">
      <text class="collab-empty-title">登录后进入项目小组</text>
      <text class="collab-empty-copy">管理任务、进度、考勤、文件和群聊。</text>
      <button class="collab-primary" @click="goLogin">去登录</button>
    </view>

    <view v-else-if="loading && !teams.length" class="collab-loading">正在读取小组…</view>

    <view v-else-if="!teams.length" class="collab-empty">
      <text class="collab-empty-title">还没有加入小组</text>
      <text class="collab-empty-copy">创建团队，或使用组长分享的邀请码加入。</text>
      <view class="collab-empty-actions">
        <button class="collab-primary" @click="openCreate">创建小组</button>
        <button class="collab-secondary" @click="openJoin">邀请码加入</button>
      </view>
    </view>

    <block v-else>
      <view class="collab-segment">
        <button
          v-for="item in viewOptions"
          :key="item.key"
          class="collab-segment-item"
          :class="{ active: activeView === item.key }"
          @click="activeView = item.key"
        >
          {{ item.label }}
        </button>
      </view>

      <view v-if="loadingWorkbench" class="collab-loading">正在同步团队数据…</view>

      <block v-else-if="workbench">
        <view class="motion-view" :key="activeView">
          <block v-if="activeView === 'overview'">
          <view class="collab-hero">
            <view class="collab-hero-head">
              <view>
                <text class="collab-hero-kicker">本周团队状态</text>
                <text class="collab-hero-title">
                  {{ stats.open_tasks }} 项任务推进中，{{ stats.blocked_tasks + stats.overdue_tasks }} 项需要关注
                </text>
              </view>
              <view class="collab-ring">{{ planPercent }}%</view>
            </view>
            <view class="collab-hero-stats">
              <view class="collab-hero-stat">
                <text>{{ stats.my_open_tasks }}</text><text>待我处理</text>
              </view>
              <view class="collab-hero-stat warn">
                <text>{{ stats.overdue_tasks + stats.blocked_tasks }}</text><text>逾期/阻塞</text>
              </view>
              <view class="collab-hero-stat">
                <text>{{ stats.reports_required - stats.reports_submitted }}</text><text>待汇报</text>
              </view>
              <view class="collab-hero-stat">
                <text>{{ stats.checkin_done }}/{{ stats.checkin_required || workbench.team.member_count }}</text><text>今日打卡</text>
              </view>
            </view>
          </view>

          <view class="collab-quick-head">
            <text>今日待办</text>
            <text>{{ quickTodoCount }} 项</text>
          </view>
          <view class="collab-todo-summary">
            <button class="collab-todo-stat" @click="activeView = 'tasks'">
              <text>{{ pendingTasks.length }}</text><text>任务待办</text>
            </button>
            <button class="collab-todo-stat reports" @click="activeView = 'reports'">
              <text>{{ pendingReportCount }}</text><text>周报待交</text>
            </button>
            <button class="collab-todo-stat" :class="attendanceSummary.tone" @click="activeView = 'attendance'">
              <text>{{ attendanceSummary.value }}</text><text>{{ attendanceSummary.label }}</text>
            </button>
          </view>

          <view v-if="todayTodoItems.length" class="collab-todo-panel">
            <button
              v-for="item in todayTodoItems"
              :key="item.key"
              class="collab-todo-row"
              @click="handleTodoItem(item)"
            >
              <view class="collab-todo-dot" :class="item.tone"></view>
              <view class="collab-todo-copy">
                <text class="collab-todo-title">{{ item.title }}</text>
                <text class="collab-todo-meta">{{ item.meta }}</text>
              </view>
              <text class="collab-todo-action">{{ item.actionLabel }}</text>
            </button>
          </view>
          <view v-else class="collab-quiet">
            今天没有待处理事项。可以查看团队动态或提前准备下一项任务。
          </view>

          <view class="collab-section">
            <view class="collab-section-head">
              <text class="collab-section-title">我的任务</text>
              <text class="collab-section-note">显示 {{ overviewPendingTasks.length }} / {{ pendingTasks.length }}</text>
            </view>
            <view v-if="pendingTasks.length" class="collab-task-panel">
              <button
                v-for="task in overviewPendingTasks"
                :key="task.id"
                class="collab-task-row"
                @click="openTasksPage"
              >
                <view class="collab-check"></view>
                <view class="collab-task-copy">
                  <text class="collab-task-title">{{ task.title }}</text>
                  <view class="collab-task-meta">
                    <text class="collab-pill" :class="task.status === 'overdue' || task.status === 'blocked' ? 'red' : 'green'">
                      {{ taskStatusLabel(task) }}
                    </text>
                    <text>{{ task.department_name || '通用' }}</text>
                    <text>{{ formatDeadline(task.deadline) }}</text>
                  </view>
                </view>
              </button>
            </view>
            <view v-else class="collab-quiet">当前没有待处理任务。</view>
          </view>

          <button v-if="workbench.milestone" class="collab-milestone" @click="openPlan">
            <view class="collab-milestone-mark">◇</view>
            <view class="collab-milestone-copy">
              <text>{{ workbench.milestone.phase }}</text>
              <text>{{ workbench.milestone.date }} · 还有 {{ workbench.milestone.remaining }} 项任务</text>
            </view>
            <text class="collab-milestone-action">查看</text>
          </button>

          <view class="collab-section">
            <view class="collab-section-head">
              <text class="collab-section-title">最近动态</text>
              <text class="collab-section-note">团队进度汇报</text>
            </view>
            <view v-if="workbench.activity.length" class="collab-activity-list">
              <view v-for="item in overviewActivity" :key="item.id" class="collab-activity-row">
                <view class="collab-activity-dot"></view>
                <view class="collab-activity-copy">
                  <text>{{ item.user_name }}</text>
                  <text>{{ item.summary || '提交了进度汇报' }}</text>
                </view>
                <text class="collab-activity-time">{{ shortTime(item.create_time) }}</text>
              </view>
            </view>
            <view v-else class="collab-quiet">还没有团队动态。</view>
          </view>
          </block>

          <block v-else-if="activeView === 'tasks'">
          <view class="collab-filter-row">
            <button
              v-for="item in taskFilters"
              :key="item.key"
              class="collab-filter"
              :class="{ active: taskFilter === item.key }"
              @click="taskFilter = item.key"
            >
              {{ item.label }}
            </button>
          </view>

          <view class="collab-summary-grid">
            <view class="collab-summary-item"><text>{{ filteredTaskCount }}</text><text>当前任务</text></view>
            <view class="collab-summary-item warn"><text>{{ stats.overdue_tasks }}</text><text>已逾期</text></view>
            <view class="collab-summary-item"><text>{{ stats.blocked_tasks }}</text><text>存在阻塞</text></view>
          </view>

          <view class="collab-inline-actions">
            <button v-if="workbench.perms?.task" class="collab-inline-button primary" @click="openTaskCreate">
              <text>＋ 新建任务</text>
            </button>
            <button class="collab-inline-button" @click="openTasksPage">全部任务</button>
          </view>

          <view class="collab-section">
            <view class="collab-section-head">
              <text class="collab-section-title">任务列表</text>
              <text class="collab-section-note">点击查看详情，勾选完成协作任务</text>
            </view>
            <view v-if="filteredTasks.length" class="collab-task-panel">
              <button v-for="task in filteredTasks.slice(0, 20)" :key="task.id" class="collab-task-row" @click="openTasksPage">
                <view
                  class="collab-check"
                  :class="{ done: task.status === 'done', disabled: task.source !== 'task' }"
                  @click.stop="toggleStandaloneTask(task)"
                >{{ task.status === 'done' ? '✓' : '' }}</view>
                <view class="collab-task-copy">
                  <text class="collab-task-title">{{ task.title }}</text>
                  <view class="collab-task-meta">
                    <text class="collab-pill" :class="task.status === 'overdue' || task.blocked ? 'red' : 'blue'">
                      {{ taskStatusLabel(task) }}
                    </text>
                    <text>{{ task.department_name || '通用' }}</text>
                    <text>{{ taskOwnerLabel(task) }}</text>
                    <text>{{ formatDeadline(task.deadline) }}</text>
                  </view>
                </view>
              </button>
            </view>
            <view v-else class="collab-quiet">当前筛选下没有任务。</view>
          </view>
          </block>

          <block v-else-if="activeView === 'reports'">
          <view class="collab-report-summary">
            <view class="collab-report-summary-item">
              <text>{{ pendingReportCount }}</text>
              <text>待提交</text>
            </view>
            <view class="collab-report-summary-item ok">
              <text>{{ latestReports.length }}</text>
              <text>近期汇报</text>
            </view>
            <view class="collab-report-summary-item blue">
              <text>{{ stats.reports_submitted }}/{{ stats.reports_required }}</text>
              <text>今日已交</text>
            </view>
          </view>

          <view class="collab-inline-actions" :class="{ three: workbench.perms?.task }">
            <button class="collab-inline-button primary" @click="openReportComposer('progress')">＋ 写周报</button>
            <button class="collab-inline-button" @click="openReportsFull">我的打卡</button>
            <button v-if="workbench.perms?.task" class="collab-inline-button" @click="openCheckinManage('sched')">打卡管理</button>
          </view>

          <view class="collab-section">
            <view class="collab-section-head">
              <text class="collab-section-title">周期打卡</text>
              <text class="collab-section-note">{{ reportsLoading ? '同步中…' : (reportsData.dues.length ? `${reportsData.dues.length} 项` : '暂无待办') }}</text>
            </view>
            <view v-if="reportsData.dues.length" class="collab-report-list">
              <view v-for="d in reportsData.dues.slice(0, 6)" :key="d.schedule.id + '-' + d.period_key" class="collab-report-card">
                <view class="collab-report-card-head">
                  <text class="collab-report-title">{{ d.schedule.title }}</text>
                  <text class="collab-report-status" :class="{ ok: !!d.log, warn: !d.log }">{{ dueStatusText(d) }}</text>
                </view>
                <text class="collab-report-meta">周期 {{ d.period_key }} · 截止 {{ d.due_at }}</text>
                <view class="collab-report-ops">
                  <button class="collab-mini-action" @click="openReportComposer('checkin', d)">
                    {{ d.log ? '查看 / 修改' : '去打卡' }}
                  </button>
                </view>
              </view>
            </view>
            <view v-else class="collab-quiet">当前没有待提交的周期打卡。</view>
          </view>

          <view class="collab-section">
            <view class="collab-section-head">
              <text class="collab-section-title">最近周报</text>
              <text class="collab-section-note">团队进度汇报</text>
            </view>
            <view v-if="latestReports.length" class="collab-log-list">
              <button v-for="log in latestReports" :key="log.id" class="collab-log-row" @click="openProgressPage">
                <view class="collab-log-avatar">{{ (log.nickname || '成').slice(0, 1) }}</view>
                <view class="collab-log-copy">
                  <view class="collab-log-head">
                    <text>{{ log.nickname || '成员' }}</text>
                    <text>{{ shortTime(log.create_time) }}</text>
                  </view>
                  <text class="collab-log-content">{{ stripHtml(log.content) || '以附件形式提交了汇报' }}</text>
                  <view class="collab-log-tags">
                    <text v-if="log.schedule_id" class="collab-pill blue">周期打卡</text>
                    <text v-else class="collab-pill green">自由汇报</text>
                    <text v-if="log.is_late" class="collab-pill red">迟交</text>
                    <text v-if="log.featured" class="collab-pill amber">优秀</text>
                  </view>
                </view>
              </button>
            </view>
            <view v-else class="collab-quiet">本周还没有团队汇报。</view>
          </view>
          </block>

          <block v-else-if="activeView === 'attendance'">
          <view v-if="attendanceLoading" class="collab-loading">正在读取考勤…</view>
          <view v-else-if="!attendanceData || !attendanceData.policy?.active" class="collab-attendance-empty">
            <view class="collab-attendance-empty-mark">勤</view>
            <text class="collab-attendance-empty-title">尚未启用考勤规则</text>
            <text class="collab-attendance-empty-copy">负责人配置考勤时段后，成员可直接在协作页打卡。</text>
            <button v-if="workbench.perms?.attendance" class="collab-mini-action" @click="openAttendanceManage('setting')">去配置考勤</button>
          </view>
          <template v-else>
            <view class="collab-attendance-hero">
              <view>
                <text class="collab-attendance-kicker">今日考勤</text>
                <text class="collab-attendance-title">{{ attendanceData.today_working ? '按计划完成今日打卡' : '今天不是考勤工作日' }}</text>
                <text class="collab-attendance-copy">{{ attendanceData.policy.name || '团队考勤' }} · {{ attendanceToday.length }} 个时段</text>
              </view>
              <view class="collab-attendance-rate">{{ attendancePending.length ? attendancePending.length : '✓' }}</view>
            </view>

            <view v-if="attendanceToday.length" class="collab-attendance-slots">
              <view v-for="c in attendanceToday" :key="c.slot_id" class="collab-attendance-slot">
                <view class="collab-attendance-slot-head">
                  <text>{{ c.slot_name }}</text>
                  <text class="collab-attendance-status" :class="attendanceCellTone(c)">{{ attendanceCellText(c) }}</text>
                </view>
                <text class="collab-attendance-time">{{ c.record ? '打卡时间 ' + String(c.record.checkin_time).slice(11, 16) : '请按时完成今日打卡' }}</text>
                <button v-if="c.status === 'can_checkin' && attendanceData.in_scope" class="collab-attendance-button" @click="submitAttendance(c)">立即打卡</button>
              </view>
            </view>
            <view v-else class="collab-quiet">今天暂无考勤时段。</view>

            <view class="collab-section">
              <view class="collab-section-head">
                <text class="collab-section-title">近 7 天</text>
                <text class="collab-section-note">我的考勤记录</text>
              </view>
              <view class="collab-attendance-recent">
                <view v-for="day in attendanceRecent" :key="day.date" class="collab-attendance-day">
                  <text class="collab-attendance-date">{{ day.date.slice(5) }}</text>
                  <view class="collab-attendance-dots">
                    <view v-for="c in day.cells" :key="c.slot_id" class="collab-attendance-dot" :class="attendanceCellTone(c)"></view>
                  </view>
                  <text class="collab-attendance-day-label">{{ day.working ? '工作日' : '休息' }}</text>
                </view>
              </view>
            </view>
            <view class="collab-inline-actions">
              <button class="collab-inline-button primary" @click="openMyAttendance('recent')">我的考勤</button>
              <button v-if="workbench.perms?.attendance" class="collab-inline-button" @click="openAttendanceManage('board')">考勤管理</button>
            </view>
          </template>
          </block>

          <block v-else>
          <button class="collab-team-overview" @click="openMembers">
            <view class="collab-avatar-stack">
              <view v-for="member in workbench.members.slice(0, 3)" :key="member.id" class="collab-mini-avatar">
                {{ memberLabel(member).slice(0, 1) }}
              </view>
              <view class="collab-mini-avatar more">+{{ Math.max(0, workbench.members.length - 3) }}</view>
            </view>
            <view class="collab-team-overview-copy">
              <text>{{ workbench.members.length }} 名成员 · {{ departments.length }} 个职能组</text>
              <text>当前查看：{{ workbench.team.name }}</text>
            </view>
            <text class="collab-arrow app-chevron right"></text>
          </button>

          <view class="collab-pulse-grid">
            <view class="collab-pulse"><text>{{ stats.checkin_done }}/{{ stats.checkin_required || workbench.team.member_count }}</text><text>今日打卡</text></view>
            <view class="collab-pulse"><text>{{ stats.reports_submitted }}/{{ stats.reports_required }}</text><text>进度汇报</text></view>
            <view class="collab-pulse"><text>{{ workbench.team.department_count }}</text><text>部门</text></view>
          </view>

          <view class="collab-section">
            <view class="collab-section-head">
              <text class="collab-section-title">成员与负载</text>
              <text class="collab-section-note">显示 {{ Math.min(memberLimit, filteredMembers.length) }} / {{ filteredMembers.length }}</text>
            </view>
            <view v-if="workbench.members.length > 12" class="collab-member-tools">
              <input v-model="memberQuery" class="collab-search" placeholder="搜索姓名、部门或角色" />
              <scroll-view class="collab-dept-row" scroll-x :show-scrollbar="false">
                <button
                  v-for="dept in departmentFilters"
                  :key="dept.id || 'all'"
                  class="collab-dept"
                  :class="{ active: memberDept === (dept.id || null) }"
                  @click="memberDept = dept.id || null"
                >
                  {{ dept.name }}
                </button>
              </scroll-view>
            </view>
            <view class="collab-member-panel">
              <button
                v-for="member in visibleMembers"
                :key="member.id"
                class="collab-member-row"
                @click="openMembers"
              >
                <view class="collab-member-avatar">{{ memberLabel(member).slice(0, 1) }}</view>
                <view class="collab-member-copy">
                  <view class="collab-member-name-row">
                    <text class="collab-member-name">{{ memberLabel(member) }}</text>
                    <text class="collab-role-chip">{{ member.is_owner ? '组长' : (member.role_names?.[0] || '成员') }}</text>
                  </view>
                  <text class="collab-member-meta">{{ member.department_name || '未分部门' }} · {{ (member.role_names || []).join('、') || '未分配角色' }}</text>
                  <view class="collab-load-line">
                    <text>{{ member.load }} 项进行中</text>
                    <view class="collab-load-bar"><view :style="{ width: Math.min(100, member.load * 18) + '%' }"></view></view>
                  </view>
                </view>
              </button>
              <button v-if="visibleMembers.length < filteredMembers.length" class="collab-load-more" @click="memberLimit += 10">
                查看全部 {{ filteredMembers.length }} 人
              </button>
            </view>
          </view>

          <view class="collab-section">
            <view class="collab-section-head"><text class="collab-section-title">资源与协作</text><text class="collab-section-note">文件、设备、群聊和成员</text></view>
            <view class="collab-resource-grid">
              <button class="collab-resource wide" @click="openTeamModule(teamModules[4])">
                <view class="collab-resource-mark">文</view><view class="collab-resource-copy"><text>小组文件</text><text>共享项目资料与附件</text></view><text class="collab-arrow app-chevron right"></text>
              </button>
              <button class="collab-resource" @click="openTeamModule(teamModules[5])">
                <view class="collab-resource-mark green">设</view><view class="collab-resource-copy"><text>设备预约</text><text>查看设备与提交预约</text></view><text class="collab-arrow app-chevron right"></text>
              </button>
              <button class="collab-resource" @click="openTeamModule(teamModules[6])">
                <view class="collab-resource-mark blue">聊</view><view class="collab-resource-copy"><text>小组群聊</text><text>团队讨论与消息</text></view><text class="collab-arrow app-chevron right"></text>
              </button>
              <button class="collab-resource" @click="openTeamModule(teamModules[7])">
                <view class="collab-resource-mark amber">人</view><view class="collab-resource-copy"><text>成员与角色</text><text>成员目录与角色说明</text></view><text class="collab-arrow app-chevron right"></text>
              </button>
            </view>
          </view>
          </block>
        </view>
      </block>
    </block>

    <view v-if="reportComposerOpen" class="collab-compose-mask" @click="reportComposerOpen = false">
      <view class="collab-compose-sheet" @click.stop>
        <view class="collab-compose-grabber"></view>
        <view class="collab-compose-head">
          <view>
            <text class="collab-compose-kicker">{{ reportMode === 'checkin' ? '周期打卡' : '团队周报' }}</text>
            <text class="collab-compose-title">{{ reportMode === 'checkin' ? (reportDue?.schedule?.title || '提交打卡') : '提交进度汇报' }}</text>
          </view>
          <button class="collab-sheet-close" @click="reportComposerOpen = false">×</button>
        </view>
        <text v-if="reportMode === 'checkin' && reportDue" class="collab-compose-note">
          周期 {{ reportDue.period_key }} · 截止 {{ reportDue.due_at }}
        </text>
        <textarea
          v-model="reportContent"
          class="collab-compose-input"
          maxlength="3000"
          placeholder="记录本期进展、问题与下一步…"
        />
        <view v-if="reportMode === 'checkin' && reportDue?.schedule?.need_self_progress" class="collab-rate-row">
          <text>自评进度</text>
          <view class="collab-stepper">
            <view @click="stepReportProgress(-10)">－</view>
            <text>{{ reportProgress }}%</text>
            <view @click="stepReportProgress(10)">＋</view>
          </view>
        </view>
        <view v-if="reportMode === 'checkin' && reportDue?.schedule?.need_self_rating" class="collab-rate-row">
          <text>自评星级</text>
          <view class="collab-stars">
            <text v-for="n in 5" :key="n" :class="{ on: n <= reportRating }" @click="reportRating = n">★</text>
          </view>
        </view>
        <button class="collab-compose-submit" :disabled="reportBusy" @click="submitReportComposer">
          {{ reportBusy ? '提交中…' : '提交' }}
        </button>
      </view>
    </view>

    <view v-if="taskCreateOpen" class="collab-compose-mask" @click="taskCreateOpen = false">
      <view class="collab-compose-sheet" @click.stop>
        <view class="collab-compose-grabber"></view>
        <view class="collab-compose-head">
          <view>
            <text class="collab-compose-kicker">协作任务</text>
            <text class="collab-compose-title">新建任务</text>
          </view>
          <button class="collab-sheet-close" @click="taskCreateOpen = false">×</button>
        </view>
        <input v-model="taskDraft.title" class="collab-compose-line" maxlength="80" placeholder="任务名称" />
        <picker mode="date" :value="taskDraft.deadline" @change="taskDraft.deadline = $event.detail.value">
          <view class="collab-compose-line">{{ taskDraft.deadline || '选择截止日期' }}</view>
        </picker>
        <picker :range="taskAssigneeOptions" range-key="label" @change="chooseTaskAssignee">
          <view class="collab-compose-line">{{ taskAssigneeLabel }}</view>
        </picker>
        <button class="collab-compose-submit" :disabled="taskSaving" @click="createTask">
          {{ taskSaving ? '创建中…' : '创建任务' }}
        </button>
      </view>
    </view>

    <view v-if="teamSheetOpen" class="collab-sheet-mask" @click="teamSheetOpen = false">
      <view class="collab-switch-sheet" @click.stop>
        <view class="collab-sheet-grabber"></view>
        <view class="collab-switch-head">
          <view class="collab-switch-copy">
            <text class="collab-switch-title">切换小组</text>
            <text class="collab-switch-summary">
              已加入 {{ teams.length }} 个小组 · 当前：{{ activeTeam?.name || '未选择' }}
            </text>
          </view>
          <button class="collab-sheet-close" @click="teamSheetOpen = false">×</button>
        </view>
        <view class="collab-team-options">
          <button
            v-for="item in teams"
            :key="item.id"
            class="collab-team-option"
            :class="{ active: item.id === activeTeamId }"
            @click="selectTeamFromSheet(item)"
          >
            <view class="collab-team-avatar">{{ (item.name || '组').slice(0, 1) }}</view>
            <view class="collab-team-option-copy">
              <text>{{ item.name }}</text>
              <text>{{ item.role_name || '成员' }} · {{ item.member_count || 0 }} 人</text>
            </view>
            <view v-if="item.id === activeTeamId" class="collab-team-current">
              <view class="collab-team-check">✓</view>
              <text>当前</text>
            </view>
            <view v-else class="collab-team-change">
              <text>切换</text>
              <text class="app-chevron right sm"></text>
            </view>
          </button>
        </view>
        <view class="collab-switch-actions">
          <button class="collab-switch-button primary" @click="openCreateFromSheet">
            <text class="collab-switch-plus">＋</text>
            <text>创建小组</text>
          </button>
          <button class="collab-switch-button" @click="openJoinFromSheet">邀请码加入</button>
        </view>
      </view>
    </view>

    <view v-if="joinOpen" class="v2-sheet-mask" @click="joinOpen = false">
      <view class="v2-sheet" @click.stop>
        <view class="v2-sheet-head">
          <view>
            <view class="v2-sheet-title">邀请码加入小组</view>
            <view class="collab-sheet-note">输入组长分享的邀请码后预览并确认。</view>
          </view>
          <button class="v2-sheet-close" @click="joinOpen = false">×</button>
        </view>
        <input v-model="inviteCode" class="v2-input" maxlength="12" placeholder="输入邀请码" />
        <button class="v2-button v2-button-secondary v2-button-block collab-sheet-button" @click="previewTeam">预览小组</button>
        <view v-if="preview" class="collab-join-preview">
          <view class="collab-join-title">{{ preview.name }}</view>
          <view class="collab-join-meta">组长 {{ preview.owner_name }} · {{ preview.member_count }} 人</view>
          <view v-if="preview.desc" class="collab-join-meta">{{ preview.desc }}</view>
        </view>
        <button class="v2-button v2-button-primary v2-button-block collab-sheet-button" :disabled="joining" @click="joinTeam">
          {{ joining ? '加入中…' : '确认加入' }}
        </button>
      </view>
    </view>
  </view>
</template>

<script setup>
import { computed, reactive, ref } from 'vue';
import { onLoad, onShareAppMessage, onShareTimeline, onShow } from '@dcloudio/uni-app';
import AppHeader from '../../components/AppHeader.vue';
import { api } from '../../utils/api.js';
import { isLoggedIn } from '../../utils/auth.js';
import { ensureLogin, toast } from '../../utils/guard.js';
import { enableShareMenu, shareApp, shareTimeline } from '../../utils/share.js';

const PENDING_INVITE = 'ec_pending_invite';
const teams = ref([]);
const activeTeamId = ref(null);
const workbench = ref(null);
const loading = ref(false);
const loadingWorkbench = ref(false);
const activeView = ref('overview');
const taskFilter = ref('mine');
const reportsData = ref({ dues: [], logs: [] });
const reportsLoading = ref(false);
const attendanceData = ref(null);
const attendanceLoading = ref(false);
const reportComposerOpen = ref(false);
const reportMode = ref('progress');
const reportDue = ref(null);
const reportContent = ref('');
const reportProgress = ref(0);
const reportRating = ref(0);
const reportBusy = ref(false);
const taskCreateOpen = ref(false);
const taskSaving = ref(false);
const taskDraft = reactive({ title: '', deadline: '', assignee_id: null });
const memberQuery = ref('');
const memberDept = ref(null);
const memberLimit = ref(8);
const teamSheetOpen = ref(false);
const joinOpen = ref(false);
const inviteCode = ref('');
const preview = ref(null);
const joining = ref(false);
const loggedIn = computed(() => isLoggedIn());
const viewOptions = [
  { key: 'overview', label: '概览' },
  { key: 'tasks', label: '任务' },
  { key: 'reports', label: '汇报' },
  { key: 'attendance', label: '考勤' },
  { key: 'team', label: '团队' },
];
const taskFilters = [
  { key: 'mine', label: '我的' },
  { key: 'all', label: '全部' },
  { key: 'review', label: '待验收' },
  { key: 'overdue', label: '逾期' },
];
const teamModules = [
  { key: 'tasks', title: '任务', path: '/packageTeam/pages/tasks/main' },
  { key: 'progress', title: '进度汇报', path: '/packageTeam/pages/progress/main' },
  { key: 'attendance', title: '考勤', path: '/packageTeam/pages/attendance/main' },
  { key: 'checkin', title: '周期打卡', path: '/packageTeam/pages/checkin/main' },
  { key: 'files', title: '小组文件', path: '/packageTeam/pages/files/main' },
  { key: 'devices', title: '设备管理', path: '/packageTeam/pages/devices/main' },
  { key: 'chat', title: '小组群聊', path: '/packageTeam/pages/chat/list' },
  { key: 'members', title: '成员与角色', path: '/packageTeam/pages/members/main' },
];

const activeTeam = computed(() => teams.value.find((team) => team.id === activeTeamId.value) || teams.value[0] || null);
const departments = computed(() => workbench.value?.departments || []);
const canManage = computed(() => Boolean(
  workbench.value?.perms?.team
  || workbench.value?.perms?.member
  || workbench.value?.perms?.role
));
const headerContext = computed(() => {
  if (!activeTeam.value) return '创建或加入一个项目小组';
  const identity = workbench.value?.me?.department_name
    || workbench.value?.me?.role_names?.[0]
    || activeTeam.value.role_name
    || '成员';
  return `${activeTeam.value.name} · ${identity}`;
});
const primaryActionLabel = computed(() => {
  if (!activeTeam.value) return '＋ 新建';
  if (activeView.value === 'team') return canManage.value ? '管理' : '成员';
  if (activeView.value === 'reports') return '写周报';
  if (activeView.value === 'attendance') return attendancePending.value.length ? '打卡' : '考勤';
  return '＋ 新建';
});
const stats = computed(() => workbench.value?.stats || {
  plan_total: 0, plan_done: 0, open_tasks: 0, my_open_tasks: 0,
  overdue_tasks: 0, blocked_tasks: 0, checkin_required: 0,
  checkin_done: 0, reports_required: 0, reports_submitted: 0,
});
const planPercent = computed(() => stats.value.plan_total ? Math.round(stats.value.plan_done / stats.value.plan_total * 100) : 0);
const pendingTasks = computed(() => workbench.value?.pending_tasks || []);
const overviewPendingTasks = computed(() => pendingTasks.value.slice(0, 3));
const overviewActivity = computed(() => (workbench.value?.activity || []).slice(0, 3));
const allTasks = computed(() => workbench.value?.tasks || []);
const filteredTasks = computed(() => {
  if (taskFilter.value === 'mine') return pendingTasks.value;
  if (taskFilter.value === 'review') return allTasks.value.filter((task) => task.status === 'review');
  if (taskFilter.value === 'overdue') return allTasks.value.filter((task) => task.status === 'overdue' || task.blocked);
  return allTasks.value;
});
const filteredTaskCount = computed(() => filteredTasks.value.length);
const departmentFilters = computed(() => [{ id: null, name: '全部' }, ...departments.value]);
const filteredMembers = computed(() => {
  const query = memberQuery.value.trim().toLowerCase();
  const members = workbench.value?.members || [];
  return members.filter((member) => {
    if (memberDept.value && member.department_id !== memberDept.value) return false;
    if (!query) return true;
    return `${memberLabel(member)} ${member.department_name || ''} ${(member.role_names || []).join(' ')}`.toLowerCase().includes(query);
  });
});
const visibleMembers = computed(() => filteredMembers.value.slice(0, memberLimit.value));
const pendingReportCount = computed(() => (reportsData.value.dues || []).filter((item) => !item.log).length);
const latestReports = computed(() => (reportsData.value.logs || []).slice(0, 6));
const attendanceToday = computed(() => attendanceData.value?.today || []);
const attendancePending = computed(() => attendanceToday.value.filter((item) => item.status === 'can_checkin'));
const attendanceRecent = computed(() => (attendanceData.value?.recent || []).slice(0, 7));
const taskAssigneeOptions = computed(() => [
  { id: null, label: '不指定成员' },
  ...(workbench.value?.members || []).map((member) => ({ id: member.id, label: memberLabel(member) })),
]);
const taskAssigneeLabel = computed(() => (
  taskAssigneeOptions.value.find((item) => item.id === taskDraft.assignee_id)?.label || '不指定成员'
));
const attendanceSummary = computed(() => {
  if (attendanceLoading.value) return { value: '…', label: '同步中', tone: 'neutral' };
  if (!attendanceData.value || !attendanceData.value.policy?.active) {
    return { value: '—', label: '未开启', tone: 'neutral' };
  }
  if (attendancePending.value.length) {
    return { value: attendancePending.value.length, label: '待打卡', tone: 'blue' };
  }
  if (attendanceToday.value.some((item) => item.status === 'absent')) {
    return { value: '!', label: '有缺勤', tone: 'red' };
  }
  if (!attendanceData.value.today_working) return { value: '休', label: '非工作日', tone: 'neutral' };
  return { value: '✓', label: '已完成', tone: 'ok' };
});
const todayTodoItems = computed(() => {
  const items = [];
  for (const due of reportsData.value.dues || []) {
    if (due.log) continue;
    items.push({
      key: `checkin:${due.schedule.id}:${due.period_key}`,
      type: 'checkin',
      data: due,
      title: `提交「${due.schedule.title}」`,
      meta: `周期 ${due.period_key} · 截止 ${due.due_at}`,
      tone: due.overdue ? 'red' : 'amber',
      actionLabel: '去打卡',
      priority: 1,
    });
  }
  for (const cell of attendanceToday.value) {
    if (cell.status === 'can_checkin') {
      items.push({
        key: `attendance:${cell.slot_id}`,
        type: 'attendance',
        data: cell,
        title: `完成${cell.slot_name || '今日'}打卡`,
        meta: '今日考勤 · 当前时段可打卡',
        tone: 'blue',
        actionLabel: '立即打卡',
        priority: 2,
      });
    } else if (cell.status === 'absent') {
      items.push({
        key: `attendance:${cell.slot_id}`,
        type: 'attendance-missing',
        data: cell,
        title: `${cell.slot_name || '今日'}考勤已缺勤`,
        meta: '可进入考勤页联系负责人补卡',
        tone: 'red',
        actionLabel: '查看',
        priority: 1,
      });
    }
  }
  for (const task of pendingTasks.value.slice(0, 6)) {
    items.push({
      key: `task:${task.id}`,
      type: 'task',
      data: task,
      title: task.title,
      meta: `${task.department_name || '通用'} · ${taskOwnerLabel(task)} · ${formatDeadline(task.deadline)}`,
      tone: task.status === 'overdue' || task.blocked ? 'red' : 'blue',
      actionLabel: '查看',
      priority: task.status === 'overdue' || task.blocked ? 3 : 4,
    });
  }
  return items.sort((a, b) => a.priority - b.priority).slice(0, 4);
});
const quickTodoCount = computed(() => (
  pendingTasks.value.length
  + pendingReportCount.value
  + attendanceToday.value.filter((item) => item.status === 'can_checkin' || item.status === 'absent').length
));

function memberLabel(member) {
  return member.real_name || member.nickname || member.username || '成员';
}

function shortTime(value) {
  return String(value || '').slice(5, 16) || '';
}

function stripHtml(value) {
  return String(value || '')
    .replace(/<br\s*\/?>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function formatDeadline(value) {
  const text = String(value || '');
  const match = text.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!match) return text || '未设截止';
  return `${Number(match[2])}月${Number(match[3])}日`;
}

function taskOwnerLabel(task) {
  const owner = String(task.assignee_name || '').trim();
  if (!owner) return task.department_name && task.department_name !== '通用' ? '部门协作' : '全队';
  if (task.department_name && owner === `${task.department_name}负责人`) return '部门协作';
  return owner.replace(/负责人$/, '') || '部门协作';
}

function taskStatusLabel(task) {
  if (task.status === 'overdue') return '已逾期';
  if (task.blocked || task.status === 'blocked') return '阻塞';
  if (task.status === 'review') return '待验收';
  if (task.status === 'done') return '已完成';
  return '待处理';
}

async function load() {
  if (!isLoggedIn()) return;
  loading.value = true;
  try {
    const result = await api.me();
    teams.value = result.teams || [];
    const preferredTeamId = Number(uni.getStorageSync('ec_collab_team_id'));
    if (preferredTeamId && teams.value.some((team) => team.id === preferredTeamId)) {
      activeTeamId.value = preferredTeamId;
      uni.removeStorageSync('ec_collab_team_id');
    } else if (!teams.value.some((team) => team.id === activeTeamId.value)) {
      activeTeamId.value = teams.value[0]?.id || null;
    }
    if (activeTeam.value) await loadWorkbench(activeTeam.value.id);
  } finally {
    loading.value = false;
  }
}

async function loadWorkbench(teamId) {
  loadingWorkbench.value = true;
  try {
    workbench.value = await api.teamWorkbench(teamId);
    memberLimit.value = 8;
    memberDept.value = null;
    memberQuery.value = '';
    loadReports();
    loadAttendance();
  } finally {
    loadingWorkbench.value = false;
  }
}

async function loadReports() {
  if (!activeTeam.value) return;
  reportsLoading.value = true;
  try {
    const [checkin, logs] = await Promise.all([
      api.checkinMy(activeTeam.value.id),
      api.collabLogs(activeTeam.value.id, { limit: 12, meta: 1 }),
    ]);
    reportsData.value = {
      dues: checkin.dues || [],
      logs: Array.isArray(logs) ? logs : [],
    };
  } catch (e) {
    reportsData.value = { dues: [], logs: [] };
  } finally {
    reportsLoading.value = false;
  }
}

async function loadAttendance() {
  if (!activeTeam.value) return;
  attendanceLoading.value = true;
  try {
    attendanceData.value = await api.attendanceMy(activeTeam.value.id);
  } catch (e) {
    attendanceData.value = null;
  } finally {
    attendanceLoading.value = false;
  }
}

function openReportComposer(mode, due = null) {
  reportMode.value = mode;
  reportDue.value = due;
  reportContent.value = '';
  reportProgress.value = 0;
  reportRating.value = 0;
  reportComposerOpen.value = true;
}

function stepReportProgress(delta) {
  reportProgress.value = Math.max(0, Math.min(100, Number(reportProgress.value) + delta));
}

async function submitReportComposer() {
  if (!activeTeam.value || reportBusy.value) return;
  if (!reportContent.value.trim()) return toast('请填写汇报内容');
  reportBusy.value = true;
  try {
    if (reportMode.value === 'checkin' && reportDue.value) {
      const schedule = reportDue.value.schedule || {};
      const card = {
        schedule_id: schedule.id,
        period_key: reportDue.value.period_key,
        content: reportContent.value.trim(),
        attachments: [],
      };
      if (schedule.need_self_progress) card.self_progress = Number(reportProgress.value) || 0;
      if (schedule.need_self_rating) card.self_rating = Number(reportRating.value) || 0;
      const res = await api.checkinSubmit(activeTeam.value.id, card);
      toast(res.message || '打卡已提交', 'success');
    } else {
      await api.collabLogCreate(activeTeam.value.id, {
        content: reportContent.value.trim(),
        attachments: [],
      });
      toast('进度周报已提交', 'success');
    }
    reportComposerOpen.value = false;
    await Promise.all([loadReports(), loadWorkbench(activeTeam.value.id)]);
  } catch (e) {
    /* request 层已提示 */
  } finally {
    reportBusy.value = false;
  }
}

async function submitAttendance(cell) {
  if (!activeTeam.value) return;
  try {
    await api.attendanceCheckin(activeTeam.value.id, { slot_id: cell.slot_id });
    toast('打卡成功', 'success');
    await Promise.all([loadAttendance(), loadWorkbench(activeTeam.value.id)]);
  } catch (e) {
    /* request 层已提示 */
  }
}

function openTaskCreate() {
  if (!workbench.value?.perms?.task) return openTasksPage();
  Object.assign(taskDraft, { title: '', deadline: '', assignee_id: null });
  taskCreateOpen.value = true;
}

function chooseTaskAssignee(event) {
  const item = taskAssigneeOptions.value[Number(event.detail.value)];
  taskDraft.assignee_id = item?.id || null;
}

async function createTask() {
  if (!activeTeam.value || taskSaving.value) return;
  if (!taskDraft.title.trim()) return toast('请填写任务名称');
  taskSaving.value = true;
  try {
    await api.collabTaskCreate(activeTeam.value.id, {
      title: taskDraft.title.trim(),
      deadline: taskDraft.deadline || null,
      assignee_id: taskDraft.assignee_id || null,
      status: 'todo',
      progress: 0,
    });
    taskCreateOpen.value = false;
    toast('任务已创建', 'success');
    await loadWorkbench(activeTeam.value.id);
  } catch (e) {
    /* request 层已提示 */
  } finally {
    taskSaving.value = false;
  }
}

async function toggleStandaloneTask(task) {
  if (!activeTeam.value || task.source !== 'task') return openTasksPage();
  const id = Number(String(task.id).replace('task:', ''));
  const done = task.status === 'done';
  try {
    await api.collabTaskUpdate(activeTeam.value.id, id, {
      status: done ? 'todo' : 'done',
      progress: done ? Math.max(0, Number(task.progress) || 0) : 100,
    });
    await loadWorkbench(activeTeam.value.id);
  } catch (e) {
    /* request 层已提示 */
  }
}

function dueStatusText(due) {
  if (due.log) return '已提交';
  if (due.overdue) return '已逾期';
  if (due.status === 'late_window') return '可补交';
  return '待提交';
}

function attendanceCellText(cell) {
  return {
    can_checkin: '待打卡',
    normal: '正常',
    late: '迟到',
    absent: '缺勤',
    leave: '请假',
    leave_pending: '请假待批',
    waiting: '未开始',
  }[cell.status] || cell.status;
}

function attendanceCellTone(cell) {
  if (['normal'].includes(cell.status)) return 'ok';
  if (['late', 'leave_pending'].includes(cell.status)) return 'warn';
  if (['absent'].includes(cell.status)) return 'red';
  if (['can_checkin'].includes(cell.status)) return 'blue';
  return 'neutral';
}

function handleTodoItem(item) {
  if (!item) return;
  if (item.type === 'checkin') return openReportComposer('checkin', item.data);
  if (item.type === 'attendance') return submitAttendance(item.data);
  if (item.type === 'attendance-missing') return openMyAttendance('recent');
  if (item.type === 'task') return openTasksPage();
}

async function switchTeam(teamId) {
  activeTeamId.value = teamId;
  activeView.value = 'overview';
  await loadWorkbench(teamId);
}

function openTeamSwitch() {
  if (teams.value.length <= 1) return toast('当前账号只加入了一个小组');
  teamSheetOpen.value = true;
}

function selectTeamFromSheet(team) {
  teamSheetOpen.value = false;
  if (team.id !== activeTeamId.value) switchTeam(team.id);
}

function openCreateFromSheet() {
  teamSheetOpen.value = false;
  openCreate();
}

function openJoinFromSheet() {
  teamSheetOpen.value = false;
  openJoin();
}

function openPrimaryAction() {
  if (!activeTeam.value) return openCreate();
  if (activeView.value === 'team') {
    return canManage.value ? openMembersManage('members') : openMembers();
  }
  if (activeView.value === 'reports') return openReportComposer('progress');
  if (activeView.value === 'attendance') {
    if (attendancePending.value.length) return submitAttendance(attendancePending.value[0]);
    return openMyAttendance('recent');
  }
  if (activeView.value === 'tasks') return openTaskCreate();
  return openReportComposer('progress');
}

function openMembers() {
  if (!activeTeam.value) return;
  uni.navigateTo({ url: `/packageTeam/pages/members/main?id=${activeTeam.value.id}` });
}

function openMembersManage(tab = 'members') {
  if (!activeTeam.value) return;
  uni.navigateTo({ url: `/packageTeam/pages/members/main?id=${activeTeam.value.id}&mode=manage&tab=${tab}` });
}

function openTasksPage() {
  if (!activeTeam.value) return;
  uni.navigateTo({ url: `/packageTeam/pages/tasks/main?id=${activeTeam.value.id}` });
}

function openProgressPage() {
  if (!activeTeam.value) return;
  uni.navigateTo({ url: `/packageTeam/pages/progress/main?id=${activeTeam.value.id}` });
}

function openMyAttendance(tab = 'today') {
  if (!activeTeam.value) return;
  uni.navigateTo({ url: `/packageTeam/pages/attendance/main?id=${activeTeam.value.id}&tab=${tab}` });
}

function openAttendanceManage(tab = 'board') {
  if (!activeTeam.value) return;
  uni.navigateTo({ url: `/packageTeam/pages/attendance/main?id=${activeTeam.value.id}&mode=manage&tab=${tab}` });
}

function openReportsFull() {
  if (!activeTeam.value) return;
  uni.navigateTo({ url: `/packageTeam/pages/checkin/main?id=${activeTeam.value.id}&tab=due` });
}

function openCheckinManage(tab = 'sched') {
  if (!activeTeam.value) return;
  uni.navigateTo({ url: `/packageTeam/pages/checkin/main?id=${activeTeam.value.id}&mode=manage&tab=${tab}` });
}

function openPlan() {
  if (!activeTeam.value) return;
  uni.navigateTo({ url: `/packageTeam/pages/tasks/main?id=${activeTeam.value.id}&tab=plans` });
}

function openTeamModule(item) {
  if (!activeTeam.value || !item) return;
  uni.navigateTo({ url: `${item.path}?id=${activeTeam.value.id}` });
}

function goLogin() {
  uni.navigateTo({ url: `/pages/login/main?redirect=${encodeURIComponent('/pages/collaboration/main')}` });
}

function openCreate() {
  if (!ensureLogin('该功能需要登录后使用')) return;
  uni.navigateTo({ url: '/packageTeam/pages/create/main' });
}

function openJoin() {
  if (!ensureLogin('该功能需要登录后使用')) return;
  joinOpen.value = true;
  inviteCode.value = '';
  preview.value = null;
}

async function previewTeam() {
  const code = inviteCode.value.trim();
  if (!code) return toast('请输入邀请码');
  preview.value = await api.teamPeek(code);
}

async function joinTeam() {
  const code = inviteCode.value.trim();
  if (!code) return toast('请输入邀请码');
  joining.value = true;
  try {
    await api.teamJoin(code);
    joinOpen.value = false;
    toast('已加入小组', 'success');
    await load();
  } finally {
    joining.value = false;
  }
}

function resumeInvite() {
  const code = uni.getStorageSync(PENDING_INVITE);
  if (!code || !isLoggedIn()) return;
  uni.removeStorageSync(PENDING_INVITE);
  joinOpen.value = true;
  inviteCode.value = String(code).trim();
  previewTeam().catch(() => {});
}

onLoad((options) => {
  if (options?.code) uni.setStorageSync(PENDING_INVITE, String(options.code).trim());
});

onShow(() => {
  enableShareMenu();
  load().then(resumeInvite);
});

onShareAppMessage(() => shareApp({ path: '/pages/collaboration/main' }));
onShareTimeline(() => shareTimeline());
</script>

<style lang="scss" scoped>
.collab-page { padding-bottom: calc(150rpx + env(safe-area-inset-bottom)); background: #f3f5f7; }
.collab-context { display: flex; max-width: 500rpx; align-items: center; gap: 10rpx; margin: 7rpx 0 0; padding: 0; overflow: hidden; border: 0; background: transparent; color: #687386; font-size: 22rpx; font-weight: 650; text-align: left; white-space: nowrap; }
.collab-context-dot { width: 12rpx; height: 12rpx; flex: 0 0 12rpx; border-radius: 50%; background: #16836b; box-shadow: 0 0 0 5rpx #e8f5f0; }
.collab-context-text { min-width: 0; overflow: hidden; text-overflow: ellipsis; }
.collab-context-chevron { flex: 0 0 auto; color: #8b95a4; font-size: 19rpx; font-weight: 500; }
.collab-context::after,
.collab-segment-item::after,
.collab-task-row::after,
.collab-filter::after,
.collab-team-overview::after,
.collab-dept::after,
.collab-member-row::after,
.collab-load-more::after,
.collab-resource::after,
.collab-primary::after,
.collab-secondary::after,
.collab-milestone::after { border: 0; }
.collab-header-action { display: flex; width: 100%; height: 62rpx; align-items: center; justify-content: center; margin: 0; padding: 0; border: 0; border-radius: 18rpx; background: #172033; color: #fff; font-size: 21rpx; font-weight: 720; }
.collab-header-action::after { border: 0; }
.collab-team-chip { display: inline-flex; height: 58rpx; align-items: center; padding: 0 20rpx; margin-right: 10rpx; border: 1rpx solid #dfe4eb; border-radius: 14rpx; background: #fff; color: #687386; font-size: 20rpx; }
.collab-team-chip.active { border-color: #86b8aa; background: #e8f5f0; color: #16836b; font-weight: 700; }
.collab-segment { display: grid; grid-template-columns: repeat(5, minmax(0, 1fr)); gap: 4rpx; height: 76rpx; padding: 6rpx; margin-top: 6rpx; border-radius: 22rpx; background: #e7ebf1; }
.collab-segment-item { display: flex; height: auto; align-items: center; justify-content: center; margin: 0; padding: 0; border: 0; border-radius: 16rpx; background: transparent; color: #6d7789; font-size: 20rpx; font-weight: 650; white-space: nowrap; }
.collab-segment-item.active { background: #ffffff; color: #172033; box-shadow: 0 2rpx 10rpx rgba(23, 32, 51, .08); }
.collab-hero { margin-top: 20rpx; padding: 28rpx 26rpx 24rpx; border-radius: 26rpx; background: #172033; color: #fff; }
.collab-hero-head { display: flex; align-items: flex-start; justify-content: space-between; gap: 20rpx; }
.collab-hero-kicker { display: block; color: rgba(255,255,255,.54); font-size: 18rpx; }
.collab-hero-title { display: block; max-width: 480rpx; margin-top: 8rpx; font-size: 31rpx; font-weight: 730; line-height: 1.42; }
.collab-ring { display: flex; width: 118rpx; height: 118rpx; flex: 0 0 118rpx; align-items: center; justify-content: center; border: 12rpx solid rgba(159,227,196,.2); border-top-color: #9fe3c4; border-right-color: #9fe3c4; border-radius: 50%; font-size: 26rpx; font-weight: 760; }
.collab-hero-stats { display: grid; grid-template-columns: repeat(4, 1fr); gap: 12rpx; margin-top: 26rpx; padding-top: 22rpx; border-top: 1rpx solid rgba(255,255,255,.1); }
.collab-hero-stat text:first-child { display: block; font-size: 29rpx; font-weight: 740; }
.collab-hero-stat text:last-child { display: block; margin-top: 7rpx; color: rgba(255,255,255,.48); font-size: 16rpx; }
.collab-hero-stat.warn text:first-child { color: #ffd092; }
.collab-section { margin-top: 28rpx; }
.collab-section-head { display: flex; align-items: baseline; justify-content: space-between; gap: 16rpx; margin-bottom: 12rpx; padding: 0 3rpx; }
.collab-section-title { color: #172033; font-size: 29rpx; font-weight: 750; }
.collab-section-note { color: #758093; font-size: 18rpx; }
.collab-task-panel, .collab-activity-list, .collab-member-panel { overflow: hidden; border: 1rpx solid #e3e7ed; border-radius: 18rpx; background: #fff; }
.collab-task-row { display: flex; width: 100%; min-height: 106rpx; align-items: flex-start; gap: 16rpx; padding: 18rpx 20rpx; border: 0; border-top: 1rpx solid #edf0f4; background: #fff; text-align: left; }
.collab-task-row:first-child { border-top: 0; }
.collab-check { width: 30rpx; height: 30rpx; flex: 0 0 30rpx; margin-top: 2rpx; border: 2rpx solid #b7c0cd; border-radius: 50%; }
.collab-task-copy { display: flex; min-width: 0; flex: 1; flex-direction: column; gap: 7rpx; }
.collab-task-title { color: #283347; font-size: 22rpx; font-weight: 660; line-height: 1.42; }
.collab-task-meta { display: flex; flex-wrap: wrap; align-items: center; gap: 8rpx; color: #7d8796; font-size: 17rpx; }
.collab-pill { padding: 5rpx 8rpx; border-radius: 6rpx; font-size: 15rpx; font-weight: 700; }
.collab-pill.green { background: #e8f5f0; color: #16836b; }
.collab-pill.blue { background: #edf2ff; color: #285fc7; }
.collab-pill.red { background: #fdeceb; color: #c84b45; }
.collab-quiet { padding: 30rpx; border: 1rpx solid #e3e7ed; border-radius: 16rpx; background: #fff; color: #8b95a4; font-size: 20rpx; text-align: center; }
.collab-milestone { display: flex; width: 100%; align-items: center; gap: 16rpx; margin-top: 20rpx; padding: 18rpx; border: 1rpx solid #dce8ff; border-radius: 18rpx; background: #edf2ff; text-align: left; }
.collab-milestone-mark { display: flex; width: 48rpx; height: 48rpx; align-items: center; justify-content: center; border-radius: 13rpx; background: #fff; color: #285fc7; font-size: 24rpx; }
.collab-milestone-copy { display: flex; min-width: 0; flex: 1; flex-direction: column; gap: 5rpx; }
.collab-milestone-copy text:first-child { color: #24334f; font-size: 22rpx; font-weight: 700; }
.collab-milestone-copy text:last-child { color: #6f7e97; font-size: 17rpx; }
.collab-milestone-action { padding: 8rpx 11rpx; border-radius: 8rpx; background: #fff; color: #285fc7; font-size: 17rpx; font-weight: 700; }
.collab-activity-row { display: flex; align-items: flex-start; gap: 12rpx; padding: 16rpx 18rpx; border-top: 1rpx solid #edf0f4; }
.collab-activity-row:first-child { border-top: 0; }
.collab-activity-dot { width: 9rpx; height: 9rpx; flex: 0 0 9rpx; margin-top: 8rpx; border-radius: 50%; background: #16836b; }
.collab-activity-copy { display: flex; min-width: 0; flex: 1; flex-direction: column; gap: 4rpx; }
.collab-activity-copy text:first-child { color: #283347; font-size: 20rpx; font-weight: 680; }
.collab-activity-copy text:last-child { color: #7d8796; font-size: 18rpx; line-height: 1.45; }
.collab-activity-time { color: #9aa3b2; font-size: 15rpx; white-space: nowrap; }
.collab-filter-row { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 4rpx; height: 64rpx; margin-top: 20rpx; padding: 5rpx; border-radius: 18rpx; background: #edf0f4; }
.collab-filter { display: flex; height: auto; align-items: center; justify-content: center; margin: 0; padding: 0 5rpx; border: 0; border-radius: 14rpx; background: transparent; color: #6d7789; font-size: 20rpx; font-weight: 650; white-space: nowrap; }
.collab-filter.active { background: #ffffff; color: #172033; box-shadow: 0 2rpx 8rpx rgba(23, 32, 51, .07); }
.collab-summary-grid { display: grid; grid-template-columns: repeat(3, 1fr); gap: 12rpx; margin-top: 18rpx; }
.collab-summary-item { padding: 20rpx 10rpx; border: 1rpx solid #e3e7ed; border-radius: 16rpx; background: #fff; text-align: center; }
.collab-summary-item text:first-child { display: block; color: #172033; font-size: 30rpx; font-weight: 750; }
.collab-summary-item text:last-child { display: block; margin-top: 6rpx; color: #758093; font-size: 17rpx; }
.collab-summary-item.warn text:first-child { color: #d57a16; }
.collab-team-overview { display: flex; width: 100%; align-items: center; gap: 14rpx; margin-top: 20rpx; padding: 18rpx; border: 1rpx solid #cce5dc; border-radius: 18rpx; background: #e8f5f0; text-align: left; }
.collab-avatar-stack { display: flex; }
.collab-mini-avatar { display: flex; width: 48rpx; height: 48rpx; align-items: center; justify-content: center; margin-left: -10rpx; border: 2rpx solid #e8f5f0; border-radius: 50%; background: #fff; color: #376e62; font-size: 16rpx; font-weight: 750; }
.collab-mini-avatar:first-child { margin-left: 0; }
.collab-mini-avatar.more { background: #172033; color: #fff; }
.collab-team-overview-copy { display: flex; min-width: 0; flex: 1; flex-direction: column; gap: 4rpx; }
.collab-team-overview-copy text:first-child { color: #244a41; font-size: 21rpx; font-weight: 700; }
.collab-team-overview-copy text:last-child { color: #5e7c74; font-size: 17rpx; }
.collab-arrow { color: #9aa3b2; font-size: 30rpx; }
.collab-pulse-grid { display: grid; grid-template-columns: repeat(3, 1fr); gap: 12rpx; margin-top: 16rpx; }
.collab-pulse { padding: 20rpx 10rpx; border: 1rpx solid #e3e7ed; border-radius: 16rpx; background: #fff; text-align: center; }
.collab-pulse text:first-child { display: block; color: #172033; font-size: 28rpx; font-weight: 750; }
.collab-pulse text:last-child { display: block; margin-top: 6rpx; color: #758093; font-size: 17rpx; }
.collab-member-tools { margin-bottom: 12rpx; }
.collab-search { height: 76rpx; padding: 0 18rpx; border: 1rpx solid #dce1e8; border-radius: 15rpx; background: #fff; font-size: 21rpx; }
.collab-dept-row { margin-top: 10rpx; white-space: nowrap; }
.collab-dept { display: inline-flex; height: 54rpx; align-items: center; padding: 0 16rpx; margin-right: 9rpx; border: 1rpx solid #dce1e8; border-radius: 12rpx; background: #fff; color: #687386; font-size: 18rpx; }
.collab-dept.active { border-color: #16836b; background: #e8f5f0; color: #16836b; font-weight: 700; }
.collab-member-row { display: flex; width: 100%; align-items: flex-start; gap: 14rpx; padding: 16rpx 18rpx; border: 0; border-top: 1rpx solid #edf0f4; background: #fff; text-align: left; }
.collab-member-row:first-child { border-top: 0; }
.collab-member-avatar { display: flex; width: 52rpx; height: 52rpx; flex: 0 0 52rpx; align-items: center; justify-content: center; border-radius: 50%; background: #edf2ff; color: #285fc7; font-size: 19rpx; font-weight: 750; }
.collab-member-copy { display: flex; min-width: 0; flex: 1; flex-direction: column; gap: 5rpx; }
.collab-member-name-row { display: flex; align-items: center; justify-content: space-between; gap: 10rpx; }
.collab-member-name { color: #172033; font-size: 22rpx; font-weight: 720; }
.collab-member-meta { color: #7b8492; font-size: 17rpx; }
.collab-role-chip { padding: 5rpx 8rpx; border-radius: 6rpx; background: #fff5e6; color: #d57a16; font-size: 15rpx; font-weight: 700; }
.collab-load-line { display: flex; align-items: center; gap: 9rpx; margin-top: 3rpx; color: #758093; font-size: 16rpx; }
.collab-load-bar { width: 90rpx; height: 6rpx; overflow: hidden; border-radius: 99rpx; background: #edf0f4; }
.collab-load-bar view { height: 100%; border-radius: inherit; background: #16836b; }
.collab-load-more { display: flex; width: 100%; min-height: 74rpx; align-items: center; justify-content: center; border: 0; border-top: 1rpx solid #edf0f4; background: #fbfcfd; color: #16836b; font-size: 19rpx; font-weight: 700; }
.collab-resource-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 12rpx; }
.collab-resource { display: flex; width: 100%; min-height: 122rpx; align-items: center; gap: 12rpx; padding: 16rpx; border: 1rpx solid #e2e7ee; border-radius: 16rpx; background: #fff; text-align: left; }
.collab-resource.wide { grid-column: 1 / -1; min-height: 105rpx; }
.collab-resource-mark { display: flex; width: 50rpx; height: 50rpx; flex: 0 0 50rpx; align-items: center; justify-content: center; border-radius: 13rpx; background: #edf2ff; color: #285fc7; font-size: 19rpx; font-weight: 750; }
.collab-resource-mark.green { background: #e8f5f0; color: #16836b; }
.collab-resource-mark.blue { background: #edf2ff; color: #285fc7; }
.collab-resource-mark.amber { background: #fff5e6; color: #d57a16; }
.collab-resource-copy { display: flex; min-width: 0; flex: 1; flex-direction: column; gap: 5rpx; }
.collab-resource-copy text:first-child { color: #172033; font-size: 21rpx; font-weight: 700; }
.collab-resource-copy text:last-child { color: #7b8492; font-size: 16rpx; }
.collab-empty { margin-top: 24rpx; padding: 60rpx 28rpx; border: 1rpx solid #e2e7ee; border-radius: 18rpx; background: #fff; text-align: center; }
.collab-empty-title { display: block; color: #172033; font-size: 28rpx; font-weight: 750; }
.collab-empty-copy { display: block; margin-top: 10rpx; color: #687386; font-size: 21rpx; line-height: 1.55; }
.collab-empty-actions { display: grid; grid-template-columns: 1fr 1fr; gap: 14rpx; margin-top: 24rpx; }
.collab-primary, .collab-secondary { display: flex; min-height: 76rpx; align-items: center; justify-content: center; margin-top: 22rpx; border-radius: 16rpx; font-size: 22rpx; font-weight: 700; }
.collab-primary { border: 0; background: #172033; color: #fff; }
.collab-secondary { border: 1rpx solid #dce1e8; background: #fff; color: #435065; }
.collab-empty-actions .collab-primary, .collab-empty-actions .collab-secondary { margin-top: 0; }
.collab-loading { padding: 70rpx 30rpx; color: #7b8492; font-size: 21rpx; text-align: center; }
.collab-sheet-note { margin-top: 5rpx; color: #687386; font-size: 20rpx; }
.collab-sheet-button { margin-top: 16rpx; }
.collab-join-preview { margin-top: 16rpx; padding: 18rpx; border-radius: 14rpx; background: #f5f7fa; }
.collab-join-title { color: #172033; font-size: 24rpx; font-weight: 750; }
.collab-join-meta { margin-top: 6rpx; color: #687386; font-size: 19rpx; line-height: 1.5; }
.collab-sheet-mask {
  position: fixed;
  inset: 0;
  z-index: 9999;
  display: flex;
  align-items: flex-end;
  background: rgba(17, 24, 39, .48);
}
.collab-switch-sheet {
  width: 100%;
  max-height: 76vh;
  box-sizing: border-box;
  display: flex;
  flex-direction: column;
  padding: 12rpx 28rpx calc(124rpx + env(safe-area-inset-bottom));
  border-radius: 28rpx 28rpx 0 0;
  background: #fff;
}
.collab-sheet-grabber {
  width: 70rpx;
  height: 7rpx;
  margin: 0 auto 24rpx;
  border-radius: 8rpx;
  background: #d9dee6;
}
.collab-switch-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 20rpx;
  margin-bottom: 20rpx;
}
.collab-switch-copy { display: flex; min-width: 0; flex: 1; flex-direction: column; gap: 6rpx; }
.collab-switch-title { display: block; color: #172033; font-size: 34rpx; font-weight: 760; line-height: 1.3; }
.collab-switch-summary {
  display: block;
  overflow: hidden;
  color: #758093;
  font-size: 19rpx;
  line-height: 1.45;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.collab-sheet-close {
  display: flex;
  width: 54rpx;
  height: 54rpx;
  align-items: center;
  justify-content: center;
  border: 0;
  border-radius: 15rpx;
  background: #f2f4f7;
  color: #536075;
  font-size: 30rpx;
}
.collab-sheet-close::after { border: 0; }
.collab-team-options {
  display: flex;
  min-height: 0;
  flex: 1;
  flex-direction: column;
  overflow: hidden auto;
  border: 1rpx solid #e3e7ed;
  border-radius: 14rpx;
  background: #ffffff;
}
.collab-team-option {
  position: relative;
  display: flex;
  width: 100%;
  min-height: 82rpx;
  align-items: center;
  gap: 12rpx;
  padding: 14rpx 16rpx;
  border: 0;
  border-top: 1rpx solid #edf0f4;
  border-radius: 0;
  background: #ffffff;
  text-align: left;
}
.collab-team-option:first-child { border-top: 0; }
.collab-team-option::after { border: 0; }
.collab-team-option.active {
  background: #f4faf7;
  box-shadow: inset 4rpx 0 0 #16836b;
}
.collab-team-avatar {
  display: flex;
  width: 48rpx;
  height: 48rpx;
  flex: 0 0 48rpx;
  align-items: center;
  justify-content: center;
  border-radius: 13rpx;
  background: #eaf0ff;
  color: #244f9e;
  font-size: 18rpx;
  font-weight: 750;
}
.collab-team-option.active .collab-team-avatar {
  background: #e8f5f0;
  color: #16836b;
}
.collab-team-option-copy { display: flex; min-width: 0; flex: 1; flex-direction: column; gap: 4rpx; }
.collab-team-option-copy text:first-child {
  overflow: hidden;
  color: #172033;
  font-size: 22rpx;
  font-weight: 700;
  line-height: 1.35;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.collab-team-option-copy text:last-child { color: #7b8492; font-size: 17rpx; line-height: 1.4; }
.collab-team-current,
.collab-team-change {
  display: inline-flex;
  flex: 0 0 auto;
  align-items: center;
  gap: 5rpx;
}
.collab-team-current {
  color: #16836b;
  font-size: 17rpx;
  font-weight: 700;
}
.collab-team-check {
  display: flex;
  width: 28rpx;
  height: 28rpx;
  align-items: center;
  justify-content: center;
  border-radius: 50%;
  background: #16836b;
  color: #ffffff;
  font-size: 16rpx;
  font-weight: 750;
}
.collab-team-change {
  color: #7b8492;
  font-size: 17rpx;
  font-weight: 650;
}
.collab-switch-actions {
  display: grid;
  flex: 0 0 auto;
  grid-template-columns: 1fr 1fr;
  gap: 10rpx;
  margin-top: 16rpx;
  padding-top: 16rpx;
  border-top: 1rpx solid #edf0f4;
}
.collab-switch-button {
  display: flex;
  height: 64rpx;
  align-items: center;
  justify-content: center;
  gap: 6rpx;
  margin: 0;
  padding: 0 12rpx;
  border: 1rpx solid #dce1e8;
  border-radius: 10rpx;
  background: #ffffff;
  color: #435065;
  font-size: 19rpx;
  font-weight: 700;
  line-height: 1;
}
.collab-switch-button.primary {
  border-color: #172033;
  background: #172033;
  color: #ffffff;
}
.collab-switch-button::after { border: 0; }
.collab-switch-plus { font-size: 23rpx; font-weight: 500; }

.collab-quick-head { display: flex; align-items: center; justify-content: space-between; gap: 12rpx; margin-top: 24rpx; padding: 0 3rpx; color: #435065; font-size: 19rpx; font-weight: 700; }
.collab-quick-head text:last-child { color: #8a94a3; font-size: 17rpx; font-weight: 500; }
.collab-quick-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 10rpx; margin-top: 10rpx; }
.collab-quick-card { display: flex; min-height: 82rpx; align-items: center; gap: 10rpx; padding: 12rpx; border: 1rpx solid #e2e7ee; border-radius: 12rpx; background: #ffffff; text-align: left; }
.collab-quick-card::after { border: 0; }
.collab-quick-icon { display: flex; width: 42rpx; height: 42rpx; flex: 0 0 42rpx; align-items: center; justify-content: center; border-radius: 11rpx; font-size: 17rpx; font-weight: 750; }
.collab-quick-card.report .collab-quick-icon { background: #eaf0ff; color: #244f9e; }
.collab-quick-card.attendance .collab-quick-icon { background: #e8f4f0; color: #16836b; }
.collab-quick-copy { display: flex; min-width: 0; flex: 1; flex-direction: column; gap: 3rpx; }
.collab-quick-copy text:first-child { color: #283347; font-size: 19rpx; font-weight: 700; }
.collab-quick-copy text:last-child { overflow: hidden; color: #7b8492; font-size: 15rpx; text-overflow: ellipsis; white-space: nowrap; }
.collab-quick-card > .app-chevron { color: #9aa3b2; }

.collab-inline-actions { display: grid; grid-template-columns: 1fr 1fr; gap: 9rpx; margin-top: 14rpx; }
.collab-inline-actions.three { grid-template-columns: repeat(3, minmax(0, 1fr)); }
.collab-inline-button { display: flex; height: 60rpx; align-items: center; justify-content: center; margin: 0; padding: 0 12rpx; border: 1rpx solid #dce1e8; border-radius: 10rpx; background: #ffffff; color: #435065; font-size: 18rpx; font-weight: 700; line-height: 1; }
.collab-inline-button.primary { border-color: #172033; background: #172033; color: #ffffff; }
.collab-inline-button::after { border: 0; }
.collab-check.done { display: flex; align-items: center; justify-content: center; border-color: #16836b; background: #16836b; color: #ffffff; font-size: 17rpx; line-height: 1; }
.collab-check.disabled { opacity: .55; }

.collab-report-summary { display: grid; grid-template-columns: repeat(3, 1fr); gap: 10rpx; }
.collab-report-summary-item { padding: 18rpx 8rpx; border: 1rpx solid #e2e7ee; border-radius: 12rpx; background: #ffffff; text-align: center; }
.collab-report-summary-item text:first-child { display: block; color: #172033; font-size: 29rpx; font-weight: 780; line-height: 1.2; }
.collab-report-summary-item text:last-child { display: block; margin-top: 5rpx; color: #758093; font-size: 16rpx; }
.collab-report-summary-item.ok text:first-child { color: #16836b; }
.collab-report-summary-item.blue text:first-child { color: #244f9e; }
.collab-report-list, .collab-log-list { overflow: hidden; border: 1rpx solid #e3e7ed; border-radius: 14rpx; background: #ffffff; }
.collab-report-card { padding: 14rpx 16rpx; border-top: 1rpx solid #edf0f4; }
.collab-report-card:first-child { border-top: 0; }
.collab-report-card-head { display: flex; align-items: center; justify-content: space-between; gap: 12rpx; }
.collab-report-title { color: #283347; font-size: 21rpx; font-weight: 700; }
.collab-report-status { flex: 0 0 auto; padding: 3rpx 7rpx; border-radius: 5rpx; font-size: 15rpx; font-weight: 700; }
.collab-report-status.ok { background: #e8f4f0; color: #16836b; }
.collab-report-status.warn { background: #fff1e4; color: #9d551c; }
.collab-report-meta { display: block; margin-top: 6rpx; color: #7b8492; font-size: 17rpx; line-height: 1.45; }
.collab-report-ops { display: flex; justify-content: flex-end; margin-top: 8rpx; }
.collab-mini-action { display: inline-flex; min-height: 48rpx; align-items: center; justify-content: center; margin: 0; padding: 0 12rpx; border: 1rpx solid #dce1e8; border-radius: 8rpx; background: #ffffff; color: #244f9e; font-size: 17rpx; font-weight: 650; line-height: 1; }
.collab-mini-action::after { border: 0; }
.collab-log-row { display: flex; width: 100%; align-items: flex-start; gap: 10rpx; padding: 13rpx 15rpx; border-top: 1rpx solid #edf0f4; background: #ffffff; text-align: left; }
.collab-log-row:first-child { border-top: 0; }
.collab-log-row::after { border: 0; }
.collab-log-avatar { display: flex; width: 40rpx; height: 40rpx; flex: 0 0 40rpx; align-items: center; justify-content: center; border-radius: 50%; background: #edf2ff; color: #244f9e; font-size: 16rpx; font-weight: 750; }
.collab-log-copy { display: flex; min-width: 0; flex: 1; flex-direction: column; gap: 4rpx; }
.collab-log-head { display: flex; align-items: center; justify-content: space-between; gap: 8rpx; }
.collab-log-head text:first-child { color: #283347; font-size: 19rpx; font-weight: 700; }
.collab-log-head text:last-child { color: #8a94a3; font-size: 15rpx; }
.collab-log-content { overflow: hidden; color: #687386; font-size: 17rpx; line-height: 1.45; text-overflow: ellipsis; white-space: nowrap; }
.collab-log-tags { display: flex; flex-wrap: wrap; gap: 5rpx; }

.collab-attendance-empty { margin-top: 14rpx; padding: 52rpx 24rpx; border: 1rpx solid #e2e7ee; border-radius: 14rpx; background: #ffffff; text-align: center; }
.collab-attendance-empty-mark { display: flex; width: 54rpx; height: 54rpx; align-items: center; justify-content: center; margin: 0 auto 12rpx; border-radius: 15rpx; background: #e8f4f0; color: #16836b; font-size: 20rpx; font-weight: 750; }
.collab-attendance-empty-title { display: block; color: #283347; font-size: 23rpx; font-weight: 750; }
.collab-attendance-empty-copy { display: block; margin: 7rpx 0 14rpx; color: #758093; font-size: 18rpx; line-height: 1.5; }
.collab-attendance-hero { display: flex; align-items: center; justify-content: space-between; gap: 16rpx; padding: 22rpx; border-radius: 18rpx; background: #172033; color: #ffffff; }
.collab-attendance-kicker { display: block; color: rgba(255, 255, 255, .56); font-size: 17rpx; }
.collab-attendance-title { display: block; margin-top: 5rpx; font-size: 26rpx; font-weight: 760; }
.collab-attendance-copy { display: block; margin-top: 6rpx; color: rgba(255, 255, 255, .56); font-size: 17rpx; }
.collab-attendance-rate { display: flex; width: 66rpx; height: 66rpx; flex: 0 0 66rpx; align-items: center; justify-content: center; border-radius: 50%; background: #9fe3c4; color: #172033; font-size: 24rpx; font-weight: 800; }
.collab-attendance-slots { display: flex; flex-direction: column; gap: 9rpx; margin-top: 12rpx; }
.collab-attendance-slot { padding: 14rpx 16rpx; border: 1rpx solid #e2e7ee; border-radius: 12rpx; background: #ffffff; }
.collab-attendance-slot-head { display: flex; align-items: center; justify-content: space-between; gap: 10rpx; color: #283347; font-size: 20rpx; font-weight: 700; }
.collab-attendance-status { padding: 3rpx 7rpx; border-radius: 5rpx; font-size: 15rpx; }
.collab-attendance-status.ok { background: #e8f4f0; color: #16836b; }
.collab-attendance-status.warn { background: #fff1e4; color: #9d551c; }
.collab-attendance-status.red { background: #fdecea; color: #a33a35; }
.collab-attendance-status.blue { background: #eaf0ff; color: #244f9e; }
.collab-attendance-status.neutral { background: #eef1f5; color: #687386; }
.collab-attendance-time { display: block; margin-top: 5rpx; color: #7b8492; font-size: 17rpx; }
.collab-attendance-button { height: 54rpx; margin: 10rpx 0 0; padding: 0 16rpx; border: 0; border-radius: 9rpx; background: #172033; color: #ffffff; font-size: 18rpx; font-weight: 700; line-height: 1; }
.collab-attendance-button::after { border: 0; }
.collab-attendance-recent { display: grid; grid-template-columns: repeat(7, minmax(0, 1fr)); overflow: hidden; border: 1rpx solid #e2e7ee; border-radius: 12rpx; background: #ffffff; }
.collab-attendance-day { padding: 12rpx 4rpx; border-left: 1rpx solid #edf0f4; text-align: center; }
.collab-attendance-day:first-child { border-left: 0; }
.collab-attendance-date { display: block; color: #687386; font-size: 15rpx; }
.collab-attendance-dots { display: flex; justify-content: center; gap: 3rpx; margin-top: 6rpx; }
.collab-attendance-dot { width: 8rpx; height: 8rpx; border-radius: 50%; background: #cbd2dc; }
.collab-attendance-dot.ok { background: #16836b; }
.collab-attendance-dot.warn { background: #d57a16; }
.collab-attendance-dot.red { background: #c84b45; }
.collab-attendance-dot.blue { background: #285fc7; }
.collab-attendance-day-label { display: block; margin-top: 6rpx; color: #8a94a3; font-size: 13rpx; }

.collab-compose-mask { position: fixed; inset: 0; z-index: 10020; display: flex; align-items: flex-end; background: rgba(17, 24, 39, .48); }
.collab-compose-sheet { width: 100%; max-height: 84vh; box-sizing: border-box; padding: 12rpx 28rpx calc(124rpx + env(safe-area-inset-bottom)); border-radius: 28rpx 28rpx 0 0; background: #ffffff; }
.collab-compose-grabber { width: 68rpx; height: 7rpx; margin: 0 auto 20rpx; border-radius: 99rpx; background: #d9dee6; }
.collab-compose-head { display: flex; align-items: flex-start; justify-content: space-between; gap: 14rpx; }
.collab-compose-head > view:first-child { min-width: 0; flex: 1; }
.collab-compose-kicker { display: block; color: #758093; font-size: 17rpx; font-weight: 650; }
.collab-compose-title { display: block; margin-top: 4rpx; color: #172033; font-size: 29rpx; font-weight: 780; line-height: 1.4; }
.collab-compose-note { display: block; margin-top: 7rpx; color: #7b8492; font-size: 17rpx; }
.collab-compose-input { width: 100%; min-height: 190rpx; box-sizing: border-box; margin-top: 14rpx; padding: 13rpx 15rpx; border: 1rpx solid #dfe4eb; border-radius: 10rpx; background: #f8fafc; color: #172033; font-size: 20rpx; line-height: 1.55; }
.collab-compose-line { display: flex; width: 100%; height: 70rpx; box-sizing: border-box; align-items: center; margin-top: 10rpx; padding: 0 14rpx; border: 1rpx solid #dfe4eb; border-radius: 10rpx; background: #f8fafc; color: #283347; font-size: 20rpx; }
.collab-rate-row { display: flex; align-items: center; justify-content: space-between; gap: 12rpx; margin-top: 12rpx; color: #435065; font-size: 19rpx; }
.collab-stepper { display: flex; align-items: center; gap: 8rpx; }
.collab-stepper view { display: flex; width: 42rpx; height: 42rpx; align-items: center; justify-content: center; border-radius: 8rpx; background: #eef1f5; color: #435065; }
.collab-stepper text { min-width: 62rpx; text-align: center; font-weight: 700; }
.collab-stars { display: flex; gap: 5rpx; color: #c3c9d2; font-size: 28rpx; }
.collab-stars text.on { color: #d99a2b; }
.collab-compose-submit { width: 100%; height: 70rpx; margin: 16rpx 0 0; border: 0; border-radius: 10rpx; background: #172033; color: #ffffff; font-size: 21rpx; font-weight: 750; line-height: 1; }
.collab-compose-submit::after { border: 0; }
.collab-compose-submit[disabled] { opacity: .55; }

.collab-todo-summary { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 9rpx; margin-top: 10rpx; }
.collab-todo-stat { display: flex; min-height: 86rpx; flex-direction: column; align-items: center; justify-content: center; gap: 4rpx; margin: 0; padding: 10rpx 6rpx; border: 1rpx solid #e2e7ee; border-radius: 12rpx; background: #ffffff; line-height: 1.2; }
.collab-todo-stat::after { border: 0; }
.collab-todo-stat text:first-child { color: #172033; font-size: 27rpx; font-weight: 780; }
.collab-todo-stat text:last-child { color: #758093; font-size: 16rpx; }
.collab-todo-stat.reports text:first-child { color: #244f9e; }
.collab-todo-stat.ok text:first-child { color: #16836b; }
.collab-todo-stat.blue text:first-child { color: #244f9e; }
.collab-todo-stat.red text:first-child { color: #a33a35; }
.collab-todo-stat.neutral text:first-child { color: #758093; }
.collab-todo-panel { overflow: hidden; margin-top: 10rpx; border: 1rpx solid #e2e7ee; border-radius: 14rpx; background: #ffffff; }
.collab-todo-row { display: flex; width: 100%; min-height: 78rpx; align-items: center; gap: 10rpx; padding: 11rpx 13rpx; border: 0; border-top: 1rpx solid #edf0f4; background: #ffffff; text-align: left; }
.collab-todo-row:first-child { border-top: 0; }
.collab-todo-row::after { border: 0; }
.collab-todo-dot { width: 10rpx; height: 10rpx; flex: 0 0 10rpx; border-radius: 50%; background: #285fc7; }
.collab-todo-dot.red { background: #c84b45; }
.collab-todo-dot.amber { background: #d57a16; }
.collab-todo-dot.blue { background: #285fc7; }
.collab-todo-copy { display: flex; min-width: 0; flex: 1; flex-direction: column; gap: 3rpx; }
.collab-todo-title { overflow: hidden; color: #283347; font-size: 19rpx; font-weight: 700; line-height: 1.4; text-overflow: ellipsis; white-space: nowrap; }
.collab-todo-meta { overflow: hidden; color: #7b8492; font-size: 15rpx; line-height: 1.4; text-overflow: ellipsis; white-space: nowrap; }
.collab-todo-action { flex: 0 0 auto; padding: 5rpx 8rpx; border-radius: 6rpx; background: #edf2ff; color: #244f9e; font-size: 15rpx; font-weight: 700; }
</style>
