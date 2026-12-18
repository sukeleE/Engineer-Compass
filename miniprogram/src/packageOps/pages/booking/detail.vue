<template>
  <view class="page-wrap" v-if="project">
    <view class="card head">
      <view class="h-row">
        <text class="h-name">{{ project.name }}</text>
        <text class="tag" :class="project.status === 'open' ? 'tag-green' : 'tag-gray'">{{ project.status === 'open' ? '开放中' : '已关闭' }}</text>
        <text class="tag tag-green">实时同步</text>
        <text v-if="canManage" class="mini-btn" @click="openProjectForm">设置</text>
      </view>
      <view v-if="project.description" class="h-desc">{{ project.description }}</view>
    </view>

    <Tabs v-model="tab" :tabs="[{ key: 'resources', label: '资源', badge: resources.length }, { key: 'bookings', label: '预约记录', badge: bookingTotal || bookings.length }, { key: 'timeline', label: '时段总览' }, { key: 'teams', label: '组队' }]" />

    <block v-if="tab === 'resources'">
      <view v-if="canManage" class="res-admin-row">
          <button class="btn btn-ghost half" @click="openResForm()">＋ 添加资源</button>
          <button v-if="AI_UI_ENABLED" class="btn btn-outline half" @click="importOpen = true">批量导入</button>
        </view>
      <view class="res-filter">
        <view class="res-search">
          <view class="rs-search-mark" aria-hidden="true"></view>
          <input v-model="resKw" class="rs-input" placeholder-class="rs-ph" placeholder="搜索资源名 / 位置 / 规格 / 分组" confirm-type="search" />
          <text v-if="resKw" class="rs-clear" @click="resKw = ''">✕</text>
        </view>
        <scroll-view v-if="showGroupTabs" scroll-x :show-scrollbar="false" class="grp-bar">
          <text v-for="g in groupTabs" :key="g.key" class="grp-chip" :class="{ on: groupFilter === g.key }" @click="pickGroup(g.key)">
            {{ g.label }} <text class="gc-num">{{ g.count }}</text>
          </text>
        </scroll-view>
      </view>
      <EmptyState v-if="!visibleResCount" icon="🔍" :text="resKw.trim() ? '没有匹配「' + resKw.trim() + '」的资源' : '暂无可预约资源'" />
      <view v-for="grp in visibleGroups" :key="grp.name || 'ungrouped'" class="res-group">
        <view class="rg-head">
          <text class="rg-name">{{ grp.label }}</text>
          <text class="rg-count">{{ grp.list.length }} 项</text>
          <text v-if="canManage && grp.name && grp.list.some((r) => !r.is_space)" class="mini-btn rg-rename"
            @click="openGroupNature(grp)">设置性质</text>
          <text v-if="canManage && grp.name" class="mini-btn rg-rename" @click="renameResGroup(grp)">重命名</text>
        </view>
        <view v-for="r in grp.list" :key="r.id" class="card res" @click="openResourceTimeline(r)">
          <view class="r-head">
            <text class="r-icon">{{ r.is_space ? '空间' : '物品' }}</text>
            <view class="r-main">
              <text class="r-name">{{ r.name }}</text>
              <text class="r-sub">{{ r.kind_label }}{{ r.location ? ' · ' + r.location : '' }}{{ r.spec ? ' · ' + r.spec : '' }}</text>
            </view>
            <view class="r-tags">
              <text class="tag" :class="resStatusCls(r)">{{ resStatusLabel(r) }}</text>
              <text v-if="r.status !== 'active'" class="tag tag-gray">已归档</text>
            </view>
          </view>
          <view class="r-meta">
            <text v-if="r.is_space">容量 {{ r.capacity }} 人</text>
            <text v-if="r.is_space" class="live-text" :class="{ busy: r.current_status !== 'free' }">
              {{ r.current_status === 'free' ? '当前空闲' : '当前占用中' }}
            </text>
            <template v-else>
              <text>总库存 {{ r.quantity }}{{ r.unit ? ' ' + r.unit : '' }}</text>
              <text v-if="r.consumed_qty">已使用 {{ r.consumed_qty }}</text>
              <text class="live-text" :class="{ busy: Number(r.current_available) <= 0 }">当前可用 {{ r.current_available || 0 }}</text>
              <text>可预约 {{ r.available_qty }}</text>
              <text v-if="r.usage_kind === 'consumable'" class="usage-tag consumable">一次性耗材</text>
              <text v-else class="usage-tag tool">工具{{ r.allow_temporary ? ' · 可临时借用' : '' }}</text>
            </template>
            <text class="mode">{{ r.approve_mode === 'first_come' ? '先到先得' : '需审批' }}</text>
          </view>
          <view class="r-live-line">
            <text v-if="r.current_booking && r.current_booking.use_mode !== 'temporary'">
              当前占用至 {{ shortSlot(r.current_booking.end_time) }} · {{ r.current_booking.booker_name }}
            </text>
            <text v-else-if="r.next_booking">
              下一占用 {{ shortSlot(r.next_booking.start_time) }}–{{ shortSlot(r.next_booking.end_time) }}
            </text>
            <text v-else-if="!r.current_booking">当前没有占用</text>
            <text v-if="r.next_booking && r.current_booking" class="r-next-sep">
              下一占用 {{ shortSlot(r.next_booking.start_time) }}
            </text>
            <text class="r-timeline-link" @click.stop="openResourceTimeline(r)">使用时间轴 ›</text>
          </view>
          <view v-if="r.status === 'active' && project.status === 'open'" class="borrow-actions">
            <button v-if="!r.is_space && r.usage_kind === 'consumable'" class="btn btn-primary btn-sm"
              :disabled="!r.available_qty" @click.stop="openConsume(r)">
              {{ r.available_qty ? '直接使用' : '已用完' }}
            </button>
            <template v-else>
              <button class="btn btn-primary btn-sm" :disabled="!r.available_qty"
                @click.stop="openUsageChoice(r)">申请使用</button>
              <button v-if="r.my_active_booking" class="btn btn-success btn-sm"
                @click.stop="openResourceReturn(r)">归还</button>
            </template>
          </view>
          <view v-if="canManage" class="r-ops">
            <text class="mini-btn" @click="openResForm(r)">编辑</text>
            <text v-if="r.status === 'active' && canGenerateQr(r)" class="mini-btn success" @click="openResourceQr(r)">二维码</text>
            <text v-if="r.status === 'active'" class="mini-btn" @click="archiveRes(r)">归档</text>
            <text v-else class="mini-btn" @click="restoreRes(r)">恢复</text>
            <text class="mini-btn danger" @click="removeRes(r)">删除</text>
          </view>
        </view>
      </view>
    </block>

    <block v-else-if="tab === 'bookings'">
      <view class="card bk-filter-card">
        <view class="bk-search-row">
          <input v-model="bookingKeyword" class="bk-search-input" placeholder="搜索资源 / 预约人 / 学号 / 用途 / 编号"
            confirm-type="search" @input="onBookingSearchInput" @confirm="loadBookings()" />
          <text class="bk-search-btn" @click="loadBookings()">搜索</text>
        </view>
        <scroll-view scroll-x :show-scrollbar="false" class="bk-status-row">
          <text v-for="s in bookingStatusOptions" :key="s.key" class="bk-filter-chip"
            :class="{ on: bookingStatus === s.key }" @click="setBookingStatus(s.key)">{{ s.label }}</text>
        </scroll-view>
        <view class="bk-filter-row">
          <picker :range="bookingModeLabels" :value="bookingModeIndex" @change="onBookingMode">
            <view class="bk-pick">{{ bookingModeLabels[bookingModeIndex] }}</view>
          </picker>
          <picker mode="date" :value="bookingFrom" @change="onBookingFrom">
            <view class="bk-pick">{{ bookingFrom || '开始日期' }}</view>
          </picker>
          <text class="bk-tilde">~</text>
          <picker mode="date" :value="bookingTo" @change="onBookingTo">
            <view class="bk-pick">{{ bookingTo || '结束日期' }}</view>
          </picker>
          <text v-if="bookingFrom || bookingTo" class="bk-clear" @click="clearBookingDate">清除</text>
        </view>
      </view>
      <EmptyState v-if="!bookingLoading && !bookings.length" icon="📅" text="当前筛选下暂无预约记录" />
      <view v-for="b in bookings" :key="b.id" class="card booking" @click="openBookingOne(b)">
        <view class="b-head">
          <text class="b-res">{{ isReg(b) ? b.item_name : b.resource_name }}</text>
          <view class="b-tags">
            <text v-if="isReg(b)" class="tag tag-blue">{{ regLabel(b) }}</text>
            <text v-if="!isReg(b) && b.use_mode === 'temporary'" class="tag tag-amber">临时借用</text>
            <text v-if="!isReg(b) && b.source === 'guest'" class="tag tag-purple">游客扫码</text>
            <text v-if="!isReg(b) && b.source === 'team'" class="tag tag-purple">固定组队</text>
            <text class="tag" :class="bkCls(b.status)">{{ bkLabel(b.status) }}</text>
          </view>
        </view>
        <image v-if="isReg(b) && b.item_thumb" :src="b.item_thumb" class="reg-thumb" mode="aspectFill" @click.stop="previewImg(b.item_thumb)" />
        <image v-if="b.return_thumb" :src="b.return_thumb" class="return-thumb" mode="aspectFill" @click.stop="previewImg(b.return_thumb)" />
        <view class="b-line">预约人：{{ b.booker_name }}<text v-if="b.booker_student_no">（{{ b.booker_student_no }}）</text></view>
        <view class="b-line">{{ (isReg(b) || b.use_mode === 'temporary') ? '借用于' : '时间' }}：{{ b.start_time }}<template v-if="!isReg(b) && b.use_mode !== 'temporary'"> ~ {{ b.end_time }}</template></view>
        <view v-if="!isReg(b) && b.headcount > 1" class="b-line">人数：{{ b.headcount }} 人</view>
        <view v-if="!isReg(b) && b.qty > 1" class="b-line">数量：{{ b.qty }}{{ b.unit ? ' ' + b.unit : ' 件' }}</view>
        <view v-if="b.purpose" class="b-line">用途：{{ b.purpose }}</view>
        <view v-if="b.status === 'completed' && b.return_time" class="b-line done-line">使用完成：{{ b.return_time }}</view>
        <view v-if="b.status === 'rejected' && b.reject_reason" class="b-reject">驳回：{{ b.reject_reason }}</view>
        <view v-if="b.perm && (b.perm.canApprove || b.perm.canReject || b.perm.canComplete || b.perm.canCancel)" class="b-ops" @click.stop>
          <view v-if="b.perm.canApprove" class="mini-btn" @click="approve(b)">批准</view>
          <view v-if="b.perm.canReject" class="mini-btn danger" @click="openReject(b)">驳回</view>
          <view v-if="b.perm.canComplete" class="mini-btn success" @click="openReturn(b)">使用完成</view>
          <view v-if="b.perm.canCancel" class="mini-btn danger" @click="cancel(b)">取消</view>
        </view>
      </view>
      <button v-if="bookings.length < bookingTotal" class="btn btn-ghost bk-more" :disabled="bookingLoadingMore" @click="loadBookings(true)">
        {{ bookingLoadingMore ? '加载中…' : '加载更多（已显示 ' + bookings.length + ' / ' + bookingTotal + '）' }}
      </button>
    </block>

    <block v-else-if="tab === 'timeline'">
      <view class="tl-head">
        <picker mode="date" :value="tlFrom" @change="onTlDate">
          <view class="tl-date">
            <text>{{ tlFrom || '本周' }}</text>
            <text class="app-chevron down sm"></text>
          </view>
        </picker>
        <text class="tl-tip">展示起 7 天内待审批/已确认预约</text>
      </view>
      <view class="res-filter">
        <view class="res-search">
          <view class="rs-search-mark" aria-hidden="true"></view>
          <input v-model="resKw" class="rs-input" placeholder-class="rs-ph" placeholder="搜索资源名 / 位置 / 规格 / 分组" confirm-type="search" />
          <text v-if="resKw" class="rs-clear" @click="resKw = ''">✕</text>
        </view>
        <scroll-view v-if="showGroupTabs" scroll-x :show-scrollbar="false" class="grp-bar">
          <text v-for="g in groupTabs" :key="g.key" class="grp-chip" :class="{ on: groupFilter === g.key }" @click="pickGroup(g.key)">
            {{ g.label }} <text class="gc-num">{{ g.count }}</text>
          </text>
        </scroll-view>
      </view>
      <view v-if="!tlData" class="empty"><view class="empty-text">加载中…</view></view>
      <EmptyState v-if="tlData && !tlData.bookings.length" icon="🗓" text="该时段窗口内没有预约" />
      <EmptyState v-if="tlData && tlData.bookings.length && !tlGroups.length" icon="🔍" :text="resKw.trim() ? '没有匹配「' + resKw.trim() + '」的资源' : '该分组下没有资源'" />
      <view v-for="g in tlGroups" :key="g.resource.id" class="card tl-group">
        <view class="tlg-head">
          <text class="tlg-name">{{ g.resource.name }}</text>
          <text class="tlg-count">{{ g.bookings.length }} 单</text>
        </view>
        <view v-if="!g.bookings.length" class="tlg-empty">窗口内无预约</view>
        <view v-for="b in g.bookings" :key="b.id" class="tl-row" @click="openBookingOne({ id: b.id })">
          <text class="tl-time">{{ String(b.start_time).slice(5, 16) }}~{{ String(b.end_time).slice(11, 16) }}</text>
          <text class="tl-who ellipsis">{{ b.booker_name }}</text>
          <text class="tag" :class="bkCls(b.status)">{{ bkLabel(b.status) }}</text>
        </view>
      </view>
    </block>

    <block v-else-if="tab === 'teams'">
      <BookingTeamPanel v-if="tab === 'teams'" :project-id="id" />
    </block>

    <!-- 预约表单 -->
    <view v-if="bookOpen" class="modal-mask" @click="bookOpen = false">
      <view class="modal" @click.stop>
        <view class="modal-title">预约「{{ bookRes ? bookRes.name : '' }}」</view>
        <scroll-view scroll-y class="modal-scroll">
          <view class="f-label">开始（日期 + 时间）</view>
          <view class="time-row">
            <view class="half">
              <picker mode="date" :value="form.date1" :start="today" @change="onDate1">
                <view class="modal-input picker-like">{{ form.date1 || '选择日期' }}</view>
              </picker>
            </view>
            <view class="half">
              <picker mode="time" :value="form.start" @change="onStart">
                <view class="modal-input picker-like">{{ form.start || '开始' }}</view>
              </picker>
            </view>
          </view>
          <view class="f-label">结束（可跨天，最长连续 7 天，每日 07:00–22:00）</view>
          <view class="time-row">
            <view class="half">
              <picker mode="date" :value="form.date2" :start="form.date1 || today" @change="onDate2">
                <view class="modal-input picker-like">{{ form.date2 || '选择日期' }}</view>
              </picker>
            </view>
            <view class="half">
              <picker mode="time" :value="form.end" @change="onEnd">
                <view class="modal-input picker-like">{{ form.end || '结束' }}</view>
              </picker>
            </view>
          </view>
          <view v-if="bookRes && !bookRes.is_space" class="f-label">借用数量（可用 {{ bookRes.available_qty }}）</view>
          <input v-if="bookRes && !bookRes.is_space" v-model.number="form.qty" class="modal-input" type="number" placeholder="数量" @input="scheduleCheck" />
          <template v-if="bookRes && bookRes.is_space">
            <view class="f-label">参与方式（本人默认计入，最多 100 人）</view>
            <view class="seg join-seg">
              <view class="seg-item" :class="{ on: form.joinMode === 'solo' }" @click="switchJoin('solo')">仅本人</view>
              <view class="seg-item" :class="{ on: form.joinMode === 'custom' }" @click="switchJoin('custom')">临时选人</view>
              <view class="seg-item" :class="{ on: form.joinMode === 'team' }" @click="switchJoin('team')">固定组队</view>
            </view>
            <template v-if="form.joinMode === 'custom'">
              <view class="part-row">
                <input v-model="partKeyword" class="modal-input part-input" placeholder="搜用户名 / 昵称 / 真名" @confirm="searchParticipants" />
                <view class="mini-btn" @click="searchParticipants">搜索</view>
              </view>
              <view v-if="partResults.length" class="part-results">
                <view v-for="u in partResults" :key="u.id" class="part-item" @click="addParticipant(u)">
                  ＋ {{ u.real_name || u.nickname || u.username }}<text v-if="u.real_name && u.nickname !== u.real_name">（{{ u.nickname || u.username }}）</text>
                </view>
              </view>
              <view class="part-chips">
                <text class="tag tag-blue">我</text>
                <text v-for="u in form.participantChips" :key="u.id" class="tag tag-gray part-chip" @click="removeParticipant(u.id)">
                  {{ u.real_name || u.nickname || u.username }} ×
                </text>
              </view>
            </template>
            <template v-else-if="form.joinMode === 'team'">
              <view v-if="!myTeams.length" class="f-hint">你还没有担任队长的组队，可在「组队」tab 先新建</view>
              <picker v-else :range="myTeams" range-key="name" :value="teamIndex" @change="onTeamPick">
                <view class="modal-input picker-like">{{ currentTeam ? currentTeam.name : '选择我创建的组队' }}</view>
              </picker>
              <view v-if="currentTeam" class="part-chips">
                <text class="tag tag-blue">我（队长）</text>
                <text v-for="m in currentTeam.members" :key="m.user_id" class="tag tag-gray part-chip">{{ m.user_name }}</text>
              </view>
            </template>
          </template>
          <view v-if="conflictInfo" class="conflict" :class="conflictInfo.ok ? 'ok' : 'no'">
            <view>{{ conflictInfo.text }}</view>
            <view v-for="(c, i) in conflictInfo.conflicts" :key="i" class="cf-item">{{ c.start_time }} ~ {{ c.end_time }}</view>
          </view>
          <view class="f-label">用途说明（选填，≤200 字）</view>
          <textarea v-model="form.purpose" class="modal-textarea" maxlength="200" placeholder="预约用途" />
        </scroll-view>
        <view class="modal-actions">
          <button class="btn btn-ghost modal-btn" @click="bookOpen = false">取消</button>
          <button class="btn btn-primary modal-btn" @click="submitBook">提交预约</button>
        </view>
      </view>
    </view>

    <!-- 申请使用方式 -->
    <view v-if="usageChoiceOpen" class="modal-mask" @click="usageChoiceOpen = false">
      <view class="modal" @click.stop>
        <view class="modal-title">申请使用「{{ usageChoiceRes ? usageChoiceRes.name : '' }}」</view>
        <view class="f-hint">请选择本次使用方式</view>
        <view class="use-choice-list">
          <button class="use-choice" :disabled="!usageChoiceRes || !usageChoiceRes.allow_temporary || !(Number(usageChoiceRes.current_available) > 0)"
            @click="chooseTemporary">
            <text class="use-choice-title">临时借用</text>
            <text class="use-choice-desc">{{ !usageChoiceRes || !usageChoiceRes.allow_temporary
              ? '管理员已关闭该资源的临时借用'
              : (Number(usageChoiceRes.current_available) > 0
                ? '当前可立即借用 ' + usageChoiceRes.current_available + ' ' + (usageChoiceRes.unit || '件') + '，使用完成后登记归还'
                : '当前已被占用，可预约未来时段') }}</text>
          </button>
          <button class="use-choice" @click="chooseReservation">
            <text class="use-choice-title">预约使用</text>
            <text class="use-choice-desc">选择日期和时段后提交预约</text>
          </button>
        </view>
        <view class="modal-actions">
          <button class="btn btn-ghost modal-btn" @click="usageChoiceOpen = false">取消</button>
        </view>
      </view>
    </view>

    <!-- 一次性耗材直接使用 -->
    <view v-if="consumeOpen" class="modal-mask" @click="consumeOpen = false">
      <view class="modal" @click.stop>
        <view class="modal-title">直接使用「{{ consumeRes ? consumeRes.name : '' }}」</view>
        <view class="consume-tip">一次性耗材无需预约和归还，登记后将从可用库存中扣减。</view>
        <template v-if="consumeRes">
          <view class="f-label">使用数量（可用 {{ consumeRes.available_qty }} {{ consumeRes.unit || '件' }}）</view>
          <input v-model.number="consumeQty" class="modal-input" type="number" placeholder="使用数量" />
        </template>
        <view class="modal-actions">
          <button class="btn btn-ghost modal-btn" @click="consumeOpen = false">取消</button>
          <button class="btn btn-primary modal-btn" :disabled="consumeBusy" @click="submitConsume">
            {{ consumeBusy ? '登记中…' : '确认使用' }}
          </button>
        </view>
      </view>
    </view>

    <!-- 已登记资源即时借用 -->
    <view v-if="tempOpen" class="modal-mask" @click="tempOpen = false">
      <view class="modal" @click.stop>
        <view class="modal-title">临时借用「{{ tempRes ? tempRes.name : '' }}」</view>
        <view class="temporary-tip">立即开始使用，无需选择预约时间。使用结束后请在预约记录中点击「使用完成」登记归还，照片可选。</view>
        <template v-if="tempRes && !tempRes.is_space">
          <view class="f-label">借用数量（当前可借 {{ tempRes.current_available }} {{ tempRes.unit || '件' }}）</view>
          <input v-model.number="tempQty" class="modal-input" type="number" placeholder="数量" />
        </template>
        <view class="f-label">用途（选填）</view>
        <textarea v-model="tempPurpose" class="modal-textarea" maxlength="200" placeholder="补充用途或使用说明" />
        <view class="modal-actions">
          <button class="btn btn-ghost modal-btn" @click="tempOpen = false">取消</button>
          <button class="btn btn-primary modal-btn" :disabled="tempBusy" @click="submitTempBorrow">
            {{ tempBusy ? '借用中…' : '确认临时借用' }}
          </button>
        </view>
      </view>
    </view>

    <!-- 添加 / 编辑资源 -->
    <view v-if="resOpen" class="modal-mask" @click="resOpen = false">
      <view class="modal" @click.stop>
        <view class="modal-title">{{ editingRes ? '编辑资源' : '添加资源' }}</view>
        <scroll-view scroll-y class="modal-scroll">
          <view class="f-label">资源类型</view>
          <picker :range="kindLabels" :value="kindIndex" :disabled="!!editingRes" @change="onKind">
            <view class="modal-input picker-like">{{ kindLabels[kindIndex] }}</view>
          </picker>
          <view class="f-label">名称</view>
          <input v-model="resForm.name" class="modal-input" maxlength="30" placeholder="资源名称（必填）" />
          <view class="f-label">分组（选填，对应导入时的工作表）</view>
          <input v-model="resForm.group_name" class="modal-input" maxlength="30" placeholder="留空为未分组，可填房间/工作表名" />
          <scroll-view v-if="groupOptions.length" scroll-x class="rg-quick">
            <text v-for="g in groupOptions" :key="g" class="rg-chip" @click="resForm.group_name = g">{{ g }}</text>
          </scroll-view>
          <view class="f-label">规格 / 位置（选填）</view>
          <input v-model="resForm.spec" class="modal-input" maxlength="40" placeholder="规格型号" />
          <input v-model="resForm.location" class="modal-input" maxlength="60" placeholder="存放位置" />
          <scroll-view v-if="locationOptions.length" scroll-x class="rg-quick">
            <text v-for="loc in locationOptions" :key="loc" class="rg-chip" @click="resForm.location = loc">{{ loc }}</text>
          </scroll-view>
          <view v-if="kindIndex === 1" class="f-label">可容纳人数</view>
          <input v-if="kindIndex === 1" v-model.number="resForm.capacity" class="modal-input" type="number" placeholder="人数（1-9999）" />
          <template v-else>
            <view class="f-label">库存数量 / 单位</view>
            <view class="time-row">
              <input v-model.number="resForm.quantity" class="modal-input half" type="number" placeholder="库存" />
              <input v-model="resForm.unit" class="modal-input half" maxlength="8" placeholder="单位（个/套）" />
            </view>
            <view v-if="editingRes" class="f-label">损坏数量</view>
            <input v-if="editingRes" v-model.number="resForm.damaged_qty" class="modal-input" type="number" placeholder="损坏数（0-9999）" />
            <view class="f-label">物品用途</view>
            <view class="seg usage-seg">
              <view class="seg-item" :class="{ on: resForm.usage_kind === 'tool' }" @click="resForm.usage_kind = 'tool'">工具</view>
              <view class="seg-item" :class="{ on: resForm.usage_kind === 'consumable' }" @click="resForm.usage_kind = 'consumable'">一次性耗材</view>
            </view>
            <view v-if="resForm.usage_kind === 'tool'" class="switch-row">
              <text>允许临时借用</text>
              <switch :checked="resForm.allow_temporary" color="#2563eb" @change="onAllowTemporary" />
            </view>
            <view class="f-hint">{{ resForm.usage_kind === 'consumable'
              ? '只允许直接使用并扣减库存，无需预约和归还'
              : '工具需要预约，使用完成后登记归还，照片可选' }}</view>
          </template>
          <view class="f-label">审批模式</view>
          <picker :range="modeLabels" :value="resForm.modeIndex" @change="onResMode">
            <view class="modal-input picker-like">{{ modeLabels[resForm.modeIndex] }}</view>
          </picker>
        </scroll-view>
        <view class="modal-actions">
          <button class="btn btn-ghost modal-btn" @click="resOpen = false">取消</button>
          <button class="btn btn-primary modal-btn" @click="submitRes">保存资源</button>
        </view>
      </view>
    </view>

    <!-- 分组资源性质 -->
    <view v-if="groupNatureOpen" class="modal-mask" @click="groupNatureOpen = false">
      <view class="modal" @click.stop>
        <view class="modal-title">设置分组资源性质</view>
        <view class="consume-tip">将统一修改分组「{{ groupNatureTarget ? groupNatureTarget.label : '' }}」内的全部物品资源，空间资源不受影响。</view>
        <view class="seg usage-seg">
          <view class="seg-item" :class="{ on: groupUsageKind === 'tool' }" @click="groupUsageKind = 'tool'">工具</view>
          <view class="seg-item" :class="{ on: groupUsageKind === 'consumable' }" @click="groupUsageKind = 'consumable'">一次性耗材</view>
        </view>
        <view v-if="groupUsageKind === 'tool'" class="switch-row">
          <text>允许临时借用</text>
          <switch :checked="groupAllowTemporary" color="#2563eb" @change="onGroupAllowTemporary" />
        </view>
        <view class="f-hint">{{ groupUsageKind === 'consumable'
          ? '耗材只能直接使用并扣减库存，无需预约和归还'
          : '工具可预约，并可选择是否允许用户临时借用' }}</view>
        <view class="modal-actions">
          <button class="btn btn-ghost modal-btn" @click="groupNatureOpen = false">取消</button>
          <button class="btn btn-primary modal-btn" :disabled="groupNatureBusy" @click="submitGroupNature">
            {{ groupNatureBusy ? '保存中…' : '应用到整个分组' }}
          </button>
        </view>
      </view>
    </view>

    <!-- 游客扫码二维码 -->
    <view v-if="resourceQrOpen" class="modal-mask" @click="resourceQrOpen = false">
      <view class="modal" @click.stop>
        <view class="modal-title">资源二维码「{{ resourceQrRes ? resourceQrRes.name : '' }}」</view>
        <scroll-view scroll-y class="modal-scroll">
          <view class="switch-row">
            <view>
              <text class="qr-main-label">开放游客扫码临时使用</text>
              <view class="f-hint">网站用户仍走预约流程；未登录用户可扫码临时使用。</view>
            </view>
            <switch :checked="resourceQrEnabled" color="#2563eb" @change="onResourceQrEnabled" />
          </view>
          <view class="qr-required">必填：姓名、学号</view>
          <view class="f-label">管理员可选附加信息</view>
          <view class="switch-row">
            <text>手机号</text>
            <switch :checked="hasResourceQrField('phone')" color="#2563eb" @change="toggleResourceQrField('phone', $event)" />
          </view>
          <view class="switch-row">
            <text>单位 / 班级</text>
            <switch :checked="hasResourceQrField('org')" color="#2563eb" @change="toggleResourceQrField('org', $event)" />
          </view>
          <view class="switch-row">
            <text>用途说明</text>
            <switch :checked="hasResourceQrField('purpose')" color="#2563eb" @change="toggleResourceQrField('purpose', $event)" />
          </view>
          <image v-if="resourceQrEnabled && resourceQrDataUrl" :src="resourceQrDataUrl" class="resource-qr-image" mode="aspectFit" />
          <view v-else class="qr-empty">{{ resourceQrEnabled ? '保存后生成二维码预览' : '游客扫码入口当前已关闭' }}</view>
          <view v-if="resourceQrUrl" class="f-hint qr-url">{{ resourceQrUrl }}</view>
        </scroll-view>
        <view class="qr-actions">
          <button v-if="resourceQrUrl" class="btn btn-ghost qr-btn" @click="copyResourceQrUrl">复制链接</button>
          <button v-if="resourceQrDataUrl" class="btn btn-outline qr-btn" @click="saveResourceQrImage">保存图片</button>
          <button class="btn btn-primary qr-btn" :disabled="resourceQrBusy" @click="saveResourceQr(false)">
            {{ resourceQrBusy ? '生成中…' : '保存配置' }}
          </button>
        </view>
        <view class="modal-actions">
          <button class="btn btn-ghost modal-btn" @click="resourceQrOpen = false">关闭</button>
          <button v-if="resourceQrEnabled" class="btn btn-outline modal-btn" :disabled="resourceQrBusy"
            @click="saveResourceQr(true)">重新生成</button>
        </view>
      </view>
    </view>

    <!-- 项目设置 -->
    <view v-if="psOpen" class="modal-mask" @click="psOpen = false">
      <view class="modal" @click.stop>
        <view class="modal-title">项目设置</view>
        <view class="f-label">项目名称</view>
        <input v-model="psForm.name" class="modal-input" maxlength="40" placeholder="项目名称（必填）" />
        <view class="f-label">项目说明</view>
        <textarea v-model="psForm.description" class="modal-textarea" maxlength="500" placeholder="项目说明（选填）" />
        <view class="f-label">默认审批模式</view>
        <picker :range="psModeLabels" :value="psForm.modeIndex" @change="onPsMode">
          <view class="modal-input picker-like">{{ psModeLabels[psForm.modeIndex] }}</view>
        </picker>
        <view class="switch-row">
          <text>开放预约</text>
          <switch :checked="psForm.open" color="#2563eb" @change="onPsStatus" />
        </view>
        <view class="f-label">协同负责人（与主负责人拥有同等资源 / 审批 / 设置管理权）</view>
        <view class="part-chips">
          <text v-for="m in psForm.managers" :key="m.id" class="tag part-chip"
            :class="m.is_owner ? 'tag-blue' : 'tag-gray'" @click="removeManager(m)">
            {{ m.name }}{{ m.is_owner ? '（主）' : ' ×' }}
          </text>
        </view>
        <view class="part-row">
          <input v-model="mgrKeyword" class="modal-input part-input" placeholder="搜用户名 / 昵称 / 真名" @confirm="searchManagers" />
          <view class="mini-btn" @click="searchManagers">搜索</view>
        </view>
        <view v-if="mgrResults.length" class="part-results">
          <view v-for="u in mgrResults" :key="u.id" class="part-item" @click="addManager(u)">
            ＋ {{ u.real_name || u.nickname || u.username }}<text v-if="u.real_name && u.nickname !== u.real_name">（{{ u.nickname || u.username }}）</text>
          </view>
        </view>
        <view class="f-hint">主负责人（项目创建者）不可移除；协同负责人最多 20 人，移除即时生效。</view>
        <view class="modal-actions">
          <button class="btn btn-ghost modal-btn" @click="psOpen = false">取消</button>
          <button class="btn btn-primary modal-btn" @click="submitProject">保存</button>
        </view>
      </view>
    </view>

    <!-- 预约详情 -->
    <view v-if="bkOpen" class="modal-mask" @click="bkOpen = false">
      <view class="modal" @click.stop>
        <view class="modal-title">预约详情</view>
        <scroll-view scroll-y class="modal-scroll" v-if="bkDetail">
          <view class="bk-head">
            <text class="bk-res">{{ isReg(bkDetail.booking) ? bkDetail.booking.item_name : bkDetail.booking.resource_name }}</text>
            <view class="b-tags">
            <text v-if="isReg(bkDetail.booking)" class="tag tag-blue">{{ regLabel(bkDetail.booking) }}</text>
            <text v-if="!isReg(bkDetail.booking) && bkDetail.booking.use_mode === 'temporary'" class="tag tag-amber">临时借用</text>
              <text class="tag" :class="bkCls(bkDetail.booking.status)">{{ bkLabel(bkDetail.booking.status) }}</text>
            </view>
          </view>
          <image v-if="isReg(bkDetail.booking) && bkDetail.booking.item_image" :src="bkDetail.booking.item_image" class="reg-photo" mode="widthFix" @click="previewImg(bkDetail.booking.item_image)" />
          <image v-if="bkDetail.booking.return_image" :src="bkDetail.booking.return_image" class="reg-photo return-photo" mode="widthFix" @click="previewImg(bkDetail.booking.return_image)" />
          <view class="b-line">预约人：{{ bkDetail.booking.booker_name }}<text v-if="bkDetail.booking.booker_student_no">（{{ bkDetail.booking.booker_student_no }}）</text></view>
          <view class="b-line">{{ (isReg(bkDetail.booking) || bkDetail.booking.use_mode === 'temporary') ? '借用于' : '时间' }}：{{ bkDetail.booking.start_time }}<template v-if="!isReg(bkDetail.booking) && bkDetail.booking.use_mode !== 'temporary'"> ~ {{ bkDetail.booking.end_time }}</template></view>
          <template v-if="!isReg(bkDetail.booking)">
            <view v-if="bkDetail.booking.qty > 1" class="b-line">数量：{{ bkDetail.booking.qty }} 件</view>
            <view v-if="bkDetail.booking.headcount > 1" class="b-line">人数：{{ bkDetail.booking.headcount }} 人</view>
            <view v-if="bkDetail.booking.participants && bkDetail.booking.participants.length" class="b-line">
              参与人：{{ bkDetail.booking.participants.map((x) => x.user_name).join('、') }}
            </view>
          </template>
          <view v-if="bkDetail.booking.purpose" class="b-line">用途：{{ bkDetail.booking.purpose }}</view>
          <view v-if="bkDetail.booking.source === 'guest' && bkDetail.booking.guest_phone" class="b-line">手机号：{{ bkDetail.booking.guest_phone }}</view>
          <view v-if="bkDetail.booking.source === 'guest' && bkDetail.booking.guest_org" class="b-line">单位/班级：{{ bkDetail.booking.guest_org }}</view>
          <view v-if="bkDetail.booking.source === 'guest' && bkDetail.booking.guest_expire_time" class="b-line">建议归还：{{ bkDetail.booking.guest_expire_time }}</view>
          <view v-if="bkDetail.booking.reject_reason" class="b-reject">驳回：{{ bkDetail.booking.reject_reason }}</view>
          <view v-if="bkDetail.booking.status === 'completed'" class="b-line done-line">
            使用完成：{{ bkDetail.booking.return_time }} · {{ bkDetail.booking.return_by_name || bkDetail.booking.booker_name }}
          </view>
          <view class="f-label">操作轨迹</view>
          <view v-for="l in bkDetail.logs" :key="l.id" class="log-row">
            <text class="log-action">{{ logLabel(l.action) }}</text>
            <text class="log-meta">{{ l.actor_name }} · {{ l.create_time }}</text>
            <text v-if="l.comment" class="log-comment">{{ l.comment }}</text>
          </view>
        </scroll-view>
        <view v-else class="loading-text">加载中…</view>
        <view v-if="bkDetail && bkDetail.booking && bkDetail.booking.perm && bkDetail.booking.perm.canComplete" class="modal-complete">
          <button class="btn btn-primary modal-btn" @click="openReturn(bkDetail.booking)">使用完成 · 归还登记</button>
        </view>
        <button class="btn btn-ghost modal-btn" @click="bkOpen = false">关闭</button>
      </view>
    </view>

    <ReturnDialog
      v-if="returnOpen"
      :title="returnTarget ? (isReg(returnTarget) ? returnTarget.item_name : returnTarget.resource_name) : ''"
      :busy="returnBusy"
      @close="returnOpen = false"
      @confirm="submitReturn"
    />
    <!-- 资源批量导入 -->
    <ResourceImport v-if="AI_UI_ENABLED && importOpen" :project-id="id" @close="importOpen = false" @imported="onImported" />
  </view>
  <view v-else class="empty"><view class="empty-text">加载中…</view></view>
</template>

<script setup>
import { ref, reactive, computed, watch } from 'vue';
import { onLoad, onShow, onHide, onUnload, onPullDownRefresh, onReachBottom } from '@dcloudio/uni-app';
import { api } from '../../../utils/api.js';
import { confirm, toast } from '../../../utils/guard.js';
import { requestSubscribe } from '../../../utils/subscribe.js';
import auth from '../../../utils/auth.js';
import Tabs from '../../../components/Tabs.vue';
import EmptyState from '../../../components/EmptyState.vue';
import BookingTeamPanel from './components/BookingTeamPanel.vue';
import ResourceImport from './components/ResourceImport.vue';
import ReturnDialog from './components/ReturnDialog.vue';
import { AI_UI_ENABLED } from '../../../utils/features.js';

const id = ref(null);
const initialResourceId = ref(0);
const initialUse = ref(false);
const initialOpened = ref(false);
const project = ref(null);
const resources = ref([]);
const bookings = ref([]);
const bookingKeyword = ref('');
const bookingStatus = ref('');
const bookingModeIndex = ref(0);
const bookingFrom = ref('');
const bookingTo = ref('');
const bookingTotal = ref(0);
const bookingLoading = ref(false);
const bookingLoadingMore = ref(false);
const bookingPage = ref(1);
const BOOKING_PAGE_SIZE = 50;
const bookingStatusOptions = [
  { key: '', label: '全部' },
  { key: 'pending', label: '待审批' },
  { key: 'confirmed', label: '使用中' },
  { key: 'completed', label: '使用完成' },
  { key: 'rejected', label: '已驳回' },
  { key: 'canceled', label: '已取消' },
];
const bookingModeLabels = ['全部方式', '预约使用', '临时借用'];
const bookingModeKeys = ['', 'scheduled', 'temporary'];
let bookingSearchTimer = null;
let pollTimer = null;
let boundaryTimer = null;
let pageVisible = false;
let pendingResourceAction = null;
const tab = ref('resources');
const canManage = computed(() => !!project.value && project.value.canManage);
// 资源搜索 + 分组切换：关键字匹配名称/规格/位置/分组，规则与网页端周视图一致（≥2 个真实分组才显示标签栏）
const resKw = ref('');
const groupFilter = ref('__all__'); // __all__=全部分组；否则为资源 group_name（空串即「未分组」）
const kwNorm = computed(() => resKw.value.trim().toLowerCase());
function matchRes(r) {
  const kw = kwNorm.value;
  if (!kw) return true;
  return [r.name, r.spec, r.location, r.group_name].some((v) => v && String(v).toLowerCase().includes(kw));
}
const groupTabs = computed(() => {
  const list = resources.value.filter(matchRes);
  const map = new Map();
  for (const r of list) {
    const key = r.group_name || '';
    if (!map.has(key)) map.set(key, { key, label: key || '未分组', count: 0 });
    map.get(key).count += 1;
  }
  return [{ key: '__all__', label: '全部', count: list.length }, ...map.values()];
});
const showGroupTabs = computed(() => groupTabs.value.length > 2);
function pickGroup(key) { groupFilter.value = key; }
// 多工作表导入后按 group_name 分组展示，结构与原 Excel 工作表一致；搜索词与分组标签联动过滤
const visibleGroups = computed(() => {
  const map = new Map();
  for (const r of resources.value) {
    if (!matchRes(r)) continue;
    if (groupFilter.value !== '__all__' && (r.group_name || '') !== groupFilter.value) continue;
    const key = r.group_name || '';
    if (!map.has(key)) map.set(key, { name: key, label: key || '未分组', list: [] });
    map.get(key).list.push(r);
  }
  return [...map.values()];
});
const visibleResCount = computed(() => visibleGroups.value.reduce((n, g) => n + g.list.length, 0));
// 搜索词或数据变化后当前分组可能消失（与网页端周视图同口径兜底），回落「全部」
watch(groupTabs, (tabs) => {
  if (groupFilter.value !== '__all__' && !tabs.some((t) => t.key === groupFilter.value)) groupFilter.value = '__all__';
});
// 切入「时段总览」即拉取（页面无 tab 切换生命周期，watch 兜底；每次切入都刷新，避免在其他 tab 下单/审批后看到旧时段数据）
watch(tab, (v) => {
  if (v === 'bookings') loadBookings();
  if (v === 'timeline') loadTimeline();
});
const groupOptions = computed(() => [...new Set(resources.value.map((r) => r.group_name).filter(Boolean))]);
// 存放位置记忆：项目内已保存过的位置去重，输入框下方快捷点选；首次无候选时手动输入，保存后即进入候选
const locationOptions = computed(() => [...new Set(resources.value.map((r) => r.location).filter(Boolean))]);
const today = new Date().toISOString().slice(0, 10);

function bkLabel(s) { return { pending: '待审批', confirmed: '使用中', completed: '使用完成', rejected: '已驳回', canceled: '已取消' }[s] || s; }
function bkCls(s) { return { pending: 'tag-amber', confirmed: 'tag-green', completed: 'tag-gray', rejected: 'tag-red', canceled: 'tag-gray' }[s] || 'tag-gray'; }
function logLabel(a) { return { created: '提交预约', approved: '审批通过', completed: '使用完成并归还', rejected: '驳回', canceled: '取消', restored: '恢复', archived: '归档' }[a] || a; }
function isReg(b) { return !!b && (b.item_kind === 'device' || b.item_kind === 'room'); }
function regLabel(b) { return b && b.item_kind === 'room' ? '教室登记' : '设备登记'; }
function previewImg(url) { uni.previewImage({ urls: [url] }); }
function snap30(hhmm) {
  const parts = String(hhmm).split(':');
  const h = parts[0];
  const m = Number(parts[1]);
  return h + ':' + (m < 30 ? '00' : '30');
}

function resStatusLabel(r) {
  if (r.current_status === 'occupied') return r.is_space ? '使用中' : '已占满';
  if (r.current_status === 'partial') return '部分占用';
  if (r.current_status === 'pending') return '待审批占位';
  if (r.current_status === 'empty') return '暂无库存';
  return '当前空闲';
}
function resStatusCls(r) {
  if (r.current_status === 'occupied' || r.current_status === 'empty') return 'tag-red';
  if (r.current_status === 'partial' || r.current_status === 'pending') return 'tag-amber';
  return 'tag-green';
}
function shortSlot(v) {
  const s = String(v || '');
  return s.slice(0, 10) === today ? s.slice(11, 16) : s.slice(5, 16).replace('-', '/');
}
function parseSlotDate(v) {
  const m = /^(\d{4})-(\d{2})-(\d{2}) (\d{2}):(\d{2})/.exec(String(v || ''));
  return m ? new Date(+m[1], +m[2] - 1, +m[3], +m[4], +m[5]) : null;
}
function scheduleBoundary(at) {
  if (boundaryTimer) clearTimeout(boundaryTimer);
  const target = parseSlotDate(at);
  if (!target) return;
  const delay = Math.max(350, Math.min(target.getTime() - Date.now() + 500, 6 * 60 * 60 * 1000));
  boundaryTimer = setTimeout(() => { if (pageVisible && !bookOpen.value) silentRefresh(); }, delay);
}

function bookingParams(page) {
  const p = { page, page_size: BOOKING_PAGE_SIZE };
  if (bookingStatus.value) p.status = bookingStatus.value;
  const mode = bookingModeKeys[bookingModeIndex.value];
  if (mode) p.mode = mode;
  if (bookingKeyword.value.trim()) p.q = bookingKeyword.value.trim();
  if (bookingFrom.value) p.from = bookingFrom.value;
  if (bookingTo.value) p.to = bookingTo.value;
  return p;
}
async function loadBookings(append = false, silent = false) {
  if (!id.value || bookingLoading.value || bookingLoadingMore.value) return;
  const targetPage = append ? bookingPage.value + 1 : 1;
  if (append) bookingLoadingMore.value = true;
  else if (!silent) bookingLoading.value = true;
  try {
    const d = await api.bookingList(id.value, bookingParams(targetPage));
    bookings.value = append ? bookings.value.concat(d.bookings || []) : (d.bookings || []);
    bookingTotal.value = Number(d.total || bookings.value.length);
    bookingPage.value = targetPage;
  } catch (e) {
    if (!silent) toast(e.message || '预约记录加载失败');
  } finally {
    bookingLoading.value = false;
    bookingLoadingMore.value = false;
  }
}
function setBookingStatus(key) {
  if (bookingStatus.value === key) return;
  bookingStatus.value = key;
  loadBookings();
}
function onBookingMode(e) {
  bookingModeIndex.value = Number(e.detail.value);
  loadBookings();
}
function onBookingFrom(e) { bookingFrom.value = e.detail.value; loadBookings(); }
function onBookingTo(e) { bookingTo.value = e.detail.value; loadBookings(); }
function clearBookingDate() {
  bookingFrom.value = '';
  bookingTo.value = '';
  loadBookings();
}
function onBookingSearchInput() {
  if (bookingSearchTimer) clearTimeout(bookingSearchTimer);
  bookingSearchTimer = setTimeout(() => loadBookings(), 350);
}

function openResourceTimeline(r) {
  if (!r) return;
  uni.navigateTo({
    url: '/packageOps/pages/booking/resource-timeline?id=' + r.id + '&project=' + id.value,
  });
}
function handlePendingResourceAction() {
  if (!pendingResourceAction) {
    const saved = uni.getStorageSync('ec_booking_resource_action');
    if (saved && Number(saved.projectId) === Number(id.value)) {
      pendingResourceAction = saved;
      uni.removeStorageSync('ec_booking_resource_action');
    }
  }
  if (!pendingResourceAction) return;
  const act = pendingResourceAction;
  pendingResourceAction = null;
  const target = resources.value.find((r) => Number(r.id) === Number(act.resourceId));
  if (!target) return;
  if (act.mode === 'temporary' && target.allow_temporary && Number(target.current_available) > 0) {
    openTempBorrow(target);
  } else if (act.mode === 'scheduled') {
    openBook(target);
  } else {
    openUsageChoice(target);
  }
}

async function load() {
  const [p, rs, ts] = await Promise.all([
    api.bookingProject(id.value),
    api.bookingResources(id.value),
    api.bookingTeams(id.value),
  ]);
  project.value = p.project;
  resources.value = rs.resources || [];
  scheduleBoundary(rs.realtime && rs.realtime.next_boundary_at);
  await loadBookings(false, true);
  if (!initialOpened.value && initialResourceId.value && initialUse.value) {
    initialOpened.value = true;
    const target = resources.value.find((r) => r.id === initialResourceId.value);
    if (target && target.status === 'active') {
      if (!target.is_space && target.usage_kind === 'consumable') openConsume(target);
      else openUsageChoice(target);
    }
  }
  const me = auth.user ? auth.user.id : null;
  myTeams.value = (ts.teams || []).filter((x) => x.owner_id === me);
  if (tab.value === 'timeline') loadTimeline();
  handlePendingResourceAction();
}

async function silentRefresh() {
  if (!pageVisible || !id.value) return;
  try {
    const [p, rs] = await Promise.all([
      api.bookingProject(id.value),
      api.bookingResources(id.value),
    ]);
    project.value = p.project;
    resources.value = rs.resources || [];
    scheduleBoundary(rs.realtime && rs.realtime.next_boundary_at);
    if (tab.value === 'bookings') await loadBookings(false, true);
    if (bookOpen.value) checkConflict();
    if (tempOpen.value && tempRes.value) {
      const fresh = resources.value.find((r) => Number(r.id) === Number(tempRes.value.id));
      if (fresh) tempRes.value = fresh;
    }
  } catch (e) { /* 静默轮询失败不打扰页面 */ }
}
function startPolling() {
  pageVisible = true;
  if (pollTimer) clearInterval(pollTimer);
  pollTimer = setInterval(() => { if (pageVisible) silentRefresh(); }, 8000);
}
function stopPolling() {
  pageVisible = false;
  if (pollTimer) clearInterval(pollTimer);
  pollTimer = null;
}

// ============ 新建预约（跨天 + 参与人 + 实时冲突预检） ============
const bookOpen = ref(false);
const bookRes = ref(null);
const form = reactive({ date1: '', start: '', date2: '', end: '', qty: 1, purpose: '', joinMode: 'solo', teamId: null, participantIds: [], participantChips: [] });
const myTeams = ref([]);
const teamIndex = ref(0);
const currentTeam = computed(() => myTeams.value[teamIndex.value] || null);
const importOpen = ref(false);
const conflictInfo = ref(null);
let conflictTimer = null;
const partKeyword = ref('');
const partResults = ref([]);
const consumeOpen = ref(false);
const consumeRes = ref(null);
const consumeQty = ref(1);
const consumeBusy = ref(false);
const usageChoiceOpen = ref(false);
const usageChoiceRes = ref(null);
const tempOpen = ref(false);
const tempRes = ref(null);
const tempQty = ref(1);
const tempPurpose = ref('');
const tempBusy = ref(false);

function openBook(r) {
  if (!r.is_space && r.usage_kind === 'consumable') return toast('一次性耗材请直接使用');
  bookRes.value = r;
  form.date1 = today; form.date2 = today; form.start = '09:00'; form.end = '10:00';
  form.qty = 1; form.purpose = ''; form.participantIds = []; form.participantChips = [];
  form.joinMode = 'solo'; form.teamId = null; teamIndex.value = 0;
  partKeyword.value = ''; partResults.value = [];
  conflictInfo.value = null;
  bookOpen.value = true;
  checkConflict();
}
function openUsageChoice(r) {
  usageChoiceRes.value = r;
  usageChoiceOpen.value = true;
}
function chooseTemporary() {
  const r = usageChoiceRes.value;
  if (!r) return;
  usageChoiceOpen.value = false;
  openTempBorrow(r);
}
function chooseReservation() {
  const r = usageChoiceRes.value;
  if (!r) return;
  usageChoiceOpen.value = false;
  openBook(r);
}
function openResourceReturn(r) {
  if (!r.my_active_booking) return;
  openReturn({ ...r.my_active_booking, resource_name: r.name });
}
function openConsume(r) {
  if (!r.available_qty) return toast('该耗材已用完');
  consumeRes.value = r;
  consumeQty.value = 1;
  consumeOpen.value = true;
}
async function submitConsume() {
  if (!consumeRes.value || consumeBusy.value) return;
  const qty = Number(consumeQty.value);
  if (!Number.isInteger(qty) || qty < 1 || qty > consumeRes.value.available_qty) {
    return toast('使用数量须为 1–' + consumeRes.value.available_qty + ' 的整数');
  }
  consumeBusy.value = true;
  try {
    const d = await api.bookingResourceConsume(consumeRes.value.id, qty);
    consumeOpen.value = false;
    toast((d && d.message) || '耗材使用已登记', 'success');
    load();
  } catch (e) {
    if (e.status === 409) load();
  } finally {
    consumeBusy.value = false;
  }
}
function openTempBorrow(r) {
  if (!r.is_space && !r.allow_temporary) return toast('该资源不允许临时借用');
  if (!(Number(r.current_available) > 0)) return toast('该资源当前已被占用，可预约未来时段');
  tempRes.value = r;
  tempQty.value = 1;
  tempPurpose.value = '';
  tempOpen.value = true;
}
async function submitTempBorrow() {
  if (!tempRes.value || tempBusy.value) return;
  const qty = tempRes.value.is_space ? 1 : Number(tempQty.value);
  if (!tempRes.value.is_space && (!Number.isInteger(qty) || qty < 1 || qty > tempRes.value.current_available)) {
    return toast('当前可借数量为 1–' + tempRes.value.current_available + ' 的整数');
  }
  tempBusy.value = true;
  try {
    await api.bookingTemporaryBorrow(id.value, {
      resource_id: tempRes.value.id,
      qty,
      purpose: tempPurpose.value.trim(),
    });
    tempOpen.value = false;
    tab.value = 'bookings';
    toast('临时借用成功，使用完成后请登记归还', 'success');
    load();
  } catch (e) {
    if (e.status === 409) load();
  } finally {
    tempBusy.value = false;
  }
}
function switchJoin(mode) {
  form.joinMode = mode;
  if (mode === 'team') {
    const t = myTeams.value[teamIndex.value];
    form.teamId = t ? t.id : null;
  } else {
    form.teamId = null;
  }
  scheduleCheck();
}
function onTeamPick(e) {
  teamIndex.value = Number(e.detail.value);
  const t = myTeams.value[teamIndex.value];
  form.teamId = t ? t.id : null;
  scheduleCheck();
}
function onDate1(e) {
  form.date1 = e.detail.value;
  if (form.date2 < form.date1) form.date2 = form.date1;
  scheduleCheck();
}
function onDate2(e) { form.date2 = e.detail.value; scheduleCheck(); }
function onStart(e) { form.start = snap30(e.detail.value); scheduleCheck(); }
function onEnd(e) { form.end = snap30(e.detail.value); scheduleCheck(); }
function scheduleCheck() {
  if (conflictTimer) clearTimeout(conflictTimer);
  conflictTimer = setTimeout(checkConflict, 400);
}
function bookingWindow() {
  if (!form.date1 || !form.date2 || !form.start || !form.end) return null;
  const start_time = form.date1 + ' ' + form.start;
  const end_time = form.date2 + ' ' + form.end;
  if (!(end_time > start_time)) return null;
  return { start_time, end_time };
}
function buildBookingCard(win) {
  const card = { resource_id: bookRes.value.id, start_time: win.start_time, end_time: win.end_time };
  if (bookRes.value.is_space) {
    if (form.joinMode === 'team' && form.teamId) {
      card.source = 'team';
      card.team_id = form.teamId;
    } else if (form.joinMode === 'custom' && form.participantIds.length) {
      card.source = 'custom';
      card.participant_ids = form.participantIds.slice();
    } else {
      card.source = 'solo';
    }
  } else {
    card.source = 'solo';
    card.qty = Number(form.qty) || 1;
  }
  return card;
}
async function checkConflict() {
  conflictInfo.value = null;
  const win = bookingWindow();
  if (!win || !bookRes.value) return;
  const card = buildBookingCard(win);
  try {
    const r = await api.bookingConflicts(id.value, card, { showError: false });
    const txt = r.would_status === 'confirmed' ? '✓ 该时段空闲，提交即确认' : '✓ 该时段空闲，提交后待审批';
    conflictInfo.value = { ok: true, text: txt, conflicts: [] };
  } catch (e) {
    const list = (e.data && e.data.conflicts) || [];
    conflictInfo.value = { ok: false, text: e.message || '该时段存在冲突', conflicts: list };
  }
}
async function searchParticipants() {
  const q = partKeyword.value.trim();
  if (!q) return;
  const r = await api.bookingUserSearch(q);
  const ids = form.participantIds;
  const myId = auth.user ? auth.user.id : null;
  partResults.value = (r.users || []).filter((u) => u.id !== myId && ids.indexOf(u.id) < 0);
}
function addParticipant(u) {
  if (form.participantIds.length >= 99) return toast('单次预约最多 100 人');
  if (form.participantIds.indexOf(u.id) >= 0) return;
  form.participantIds.push(u.id);
  form.participantChips.push({ id: u.id, nickname: u.nickname, username: u.username, real_name: u.real_name || '' });
  partResults.value = partResults.value.filter((x) => x.id !== u.id);
  scheduleCheck();
}
function removeParticipant(uid) {
  form.participantIds = form.participantIds.filter((x) => x !== uid);
  form.participantChips = form.participantChips.filter((x) => x.id !== uid);
  scheduleCheck();
}
function nowSlotText() {
  const d = new Date();
  const p2 = (n) => String(n).padStart(2, '0');
  return d.getFullYear() + '-' + p2(d.getMonth() + 1) + '-' + p2(d.getDate()) + ' ' + p2(d.getHours()) + ':' + p2(d.getMinutes());
}
async function submitBook() {
  if (!form.date1 || !form.date2 || !form.start || !form.end) return toast('请完整选择开始与结束时间');
  const win = bookingWindow();
  if (!win) return toast('结束时间需晚于开始时间');
  if (win.start_time < nowSlotText()) return toast('开始时间不能早于当前时间');
  if (bookRes.value && !bookRes.value.is_space) {
    const qty = Number(form.qty);
    if (!Number.isInteger(qty) || qty < 1 || qty > bookRes.value.available_qty) {
      return toast('借用数量须为 1–' + bookRes.value.available_qty + ' 的整数');
    }
  }
  const card = buildBookingCard(win);
  card.purpose = form.purpose.trim();
  requestSubscribe(['booking']); // 点击手势内同步触发订阅授权（已配置模板才弹），不阻塞提交
  try {
    await api.bookingCreate(id.value, card);
    bookOpen.value = false;
    toast('预约已提交', 'success');
    tab.value = 'bookings';
    load();
  } catch (e) { /* 409 冲突等已 toast */ }
}
function onImported() {
  importOpen.value = false;
  load();
}

// ============ 资源管理（新增/编辑/归档/删除） ============
const resOpen = ref(false);
const editingRes = ref(null);
const kindLabels = ['物品资源', '空间资源'];
const modeLabels = ['审批制', '先到先得'];
const kindIndex = ref(0);
const resForm = reactive({
  name: '', group_name: '', spec: '', location: '', capacity: '', quantity: 1, unit: '',
  damaged_qty: 0, usage_kind: 'tool', allow_temporary: true, modeIndex: 0,
});
const groupNatureOpen = ref(false);
const groupNatureTarget = ref(null);
const groupUsageKind = ref('tool');
const groupAllowTemporary = ref(true);
const groupNatureBusy = ref(false);
const resourceQrOpen = ref(false);
const resourceQrRes = ref(null);
const resourceQrEnabled = ref(false);
const resourceQrFields = ref([]);
const resourceQrDataUrl = ref('');
const resourceQrUrl = ref('');
const resourceQrBusy = ref(false);
function openResForm(r) {
  editingRes.value = r || null;
  if (r) {
    kindIndex.value = r.is_space ? 1 : 0;
    resForm.name = r.name;
    resForm.group_name = r.group_name || '';
    resForm.spec = r.spec || '';
    resForm.location = r.location || '';
    resForm.capacity = r.capacity || '';
    resForm.quantity = r.quantity || 1;
    resForm.unit = r.unit || '';
    resForm.damaged_qty = r.damaged_qty || 0;
    resForm.usage_kind = r.usage_kind === 'consumable' ? 'consumable' : 'tool';
    resForm.allow_temporary = resForm.usage_kind === 'tool' && !!r.allow_temporary;
    resForm.modeIndex = r.approve_mode === 'first_come' ? 1 : 0;
  } else {
    kindIndex.value = 0;
    Object.assign(resForm, {
      name: '', group_name: '', spec: '', location: '', capacity: '', quantity: 1, unit: '',
      damaged_qty: 0, usage_kind: 'tool', allow_temporary: true, modeIndex: 0,
    });
  }
  resOpen.value = true;
}
function onKind(e) { kindIndex.value = Number(e.detail.value); }
function onResMode(e) { resForm.modeIndex = Number(e.detail.value); }
function onAllowTemporary(e) { resForm.allow_temporary = !!e.detail.value; }
function onGroupAllowTemporary(e) { groupAllowTemporary.value = !!e.detail.value; }
function canGenerateQr(r) {
  return r.is_space || (r.usage_kind === 'tool' && r.allow_temporary);
}
function hasResourceQrField(key) {
  return resourceQrFields.value.indexOf(key) >= 0;
}
function onResourceQrEnabled(e) { resourceQrEnabled.value = !!e.detail.value; }
function toggleResourceQrField(key, e) {
  const next = resourceQrFields.value.filter((x) => x !== key);
  if (e.detail.value) next.push(key);
  resourceQrFields.value = next;
}
async function openResourceQr(r) {
  resourceQrRes.value = r;
  resourceQrEnabled.value = !!r.public_use_enabled;
  resourceQrFields.value = Array.isArray(r.public_form_fields) ? r.public_form_fields.slice() : [];
  resourceQrDataUrl.value = '';
  resourceQrUrl.value = '';
  resourceQrOpen.value = true;
  if (resourceQrEnabled.value) await saveResourceQr(false, true);
}
async function saveResourceQr(rotate = false, silent = false) {
  if (!resourceQrRes.value || resourceQrBusy.value) return;
  resourceQrBusy.value = true;
  try {
    const out = await api.bookingResourcePublicQr(resourceQrRes.value.id, {
      enabled: resourceQrEnabled.value,
      fields: resourceQrFields.value,
      rotate,
    });
    resourceQrDataUrl.value = out.qr_data_url || '';
    resourceQrUrl.value = out.public_url || '';
    resourceQrRes.value.public_use_enabled = out.public_use_enabled;
    resourceQrRes.value.public_form_fields = out.public_form_fields;
    resourceQrRes.value.public_qr_token = out.public_qr_token;
    if (!silent) toast(out.message || '二维码配置已保存', 'success');
  } finally {
    resourceQrBusy.value = false;
  }
}
function copyResourceQrUrl() {
  if (!resourceQrUrl.value) return;
  uni.setClipboardData({
    data: resourceQrUrl.value,
    success: () => toast('二维码链接已复制', 'success'),
  });
}
function saveResourceQrImage() {
  if (!resourceQrDataUrl.value) return;
  const base64 = resourceQrDataUrl.value.split(',')[1] || '';
  if (!base64) return toast('二维码图片尚未生成');
  const fs = uni.getFileSystemManager();
  const filePath = `${wx.env.USER_DATA_PATH}/resource-use-qr.png`;
  fs.writeFile({
    filePath,
    data: base64,
    encoding: 'base64',
    success: () => {
      uni.saveImageToPhotosAlbum({
        filePath,
        success: () => toast('二维码已保存到相册', 'success'),
        fail: () => toast('保存失败，请检查相册权限'),
      });
    },
    fail: () => toast('二维码图片保存失败'),
  });
}
async function submitRes() {
  if (!resForm.name.trim()) return toast('请填写资源名称');
  const isSpace = kindIndex.value === 1;
  const card = {
    name: resForm.name.trim(),
    group_name: resForm.group_name.trim().slice(0, 30),
    spec: resForm.spec.trim(),
    location: resForm.location.trim(),
    approve_mode: resForm.modeIndex === 1 ? 'first_come' : 'approval',
  };
  if (isSpace) card.capacity = Number(resForm.capacity);
  else {
    card.quantity = Number(resForm.quantity);
    card.unit = resForm.unit.trim();
    card.usage_kind = resForm.usage_kind;
    card.allow_temporary = resForm.usage_kind === 'tool' && resForm.allow_temporary;
    if (editingRes.value) card.damaged_qty = Number(resForm.damaged_qty) || 0;
  }
  if (editingRes.value) await api.bookingResourceUpdate(editingRes.value.id, card);
  else await api.bookingResourceCreate(id.value, card);
  resOpen.value = false;
  toast(editingRes.value ? '已保存' : '资源已添加', 'success');
  load();
}
async function archiveRes(r) {
  if (!(await confirm('归档「' + r.name + '」？归档后不再接受新预约，历史预约保留。'))) return;
  await api.bookingResourceArchive(r.id);
  toast('已归档', 'success');
  load();
}
async function restoreRes(r) {
  await api.bookingResourceRestore(r.id);
  toast('已恢复', 'success');
  load();
}
async function removeRes(r) {
  if (!(await confirm('删除资源「' + r.name + '」？已有预约记录的资源不可删除，请改用归档。'))) return;
  await api.bookingResourceDelete(r.id);
  toast('已删除', 'success');
  load();
}

function openGroupNature(grp) {
  const items = grp.list.filter((r) => !r.is_space);
  groupNatureTarget.value = grp;
  groupUsageKind.value = items.length && items.every((r) => r.usage_kind === 'consumable') ? 'consumable' : 'tool';
  groupAllowTemporary.value = items.some((r) => r.allow_temporary);
  groupNatureOpen.value = true;
}
async function submitGroupNature() {
  if (!groupNatureTarget.value || groupNatureBusy.value) return;
  groupNatureBusy.value = true;
  try {
    const out = await api.bookingResourceGroupUsage(id.value, {
      group_name: groupNatureTarget.value.name,
      usage_kind: groupUsageKind.value,
      allow_temporary: groupUsageKind.value === 'tool' && groupAllowTemporary.value,
    });
    groupNatureOpen.value = false;
    toast(out.message || '分组资源性质已更新', 'success');
    load();
  } finally {
    groupNatureBusy.value = false;
  }
}

// 分组重命名：整组（对应一个 Excel 工作表）批量改名
function renameResGroup(grp) {
  uni.showModal({
    title: '重命名分组',
    editable: true,
    placeholderText: '输入新的分组名称',
    content: grp.name,
    success: async (m) => {
      if (!m.confirm) return;
      const to = (m.content || '').trim().slice(0, 30);
      if (!to) return toast('分组名称不能为空');
      if (to === grp.name) return;
      try {
        const out = await api.bookingResourceGroupRename(id.value, grp.name, to);
        toast(out.message || '分组已重命名', 'success');
        load();
      } catch (e) {
        toast(e && e.message ? e.message : '重命名失败');
      }
    },
  });
}

// ============ 项目设置 ============
const psOpen = ref(false);
const psModeLabels = ['审批制（提交后负责人审批）', '先到先得（提交即确认）'];
const psForm = reactive({ name: '', description: '', modeIndex: 0, open: true, managers: [] });
const mgrKeyword = ref('');
const mgrResults = ref([]);
function openProjectForm() {
  const p = project.value;
  psForm.name = p.name;
  psForm.description = p.description || '';
  psForm.modeIndex = p.default_approve_mode === 'first_come' ? 1 : 0;
  psForm.open = p.status === 'open';
  psForm.managers = Array.isArray(p.managers) ? p.managers.map((m) => ({ ...m })) : [];
  mgrKeyword.value = '';
  mgrResults.value = [];
  psOpen.value = true;
}
function onPsMode(e) { psForm.modeIndex = Number(e.detail.value); }
function onPsStatus(ev) { psForm.open = ev.detail.value; }
async function submitProject() {
  if (!psForm.name.trim()) return toast('请填写项目名称');
  await api.bookingProjectUpdate(id.value, {
    name: psForm.name.trim(),
    description: psForm.description.trim(),
    default_approve_mode: psForm.modeIndex === 1 ? 'first_come' : 'approval',
    status: psForm.open ? 'open' : 'closed',
  });
  psOpen.value = false;
  toast('已保存', 'success');
  load();
}
async function searchManagers() {
  const q = mgrKeyword.value.trim();
  if (!q) return;
  const r = await api.bookingUserSearch(q);
  const exist = new Set(psForm.managers.map((m) => m.id));
  mgrResults.value = (r.users || []).filter((u) => !exist.has(u.id));
}
async function addManager(u) {
  const d = await api.bookingManagerAdd(id.value, u.id);
  project.value = d.project;
  psForm.managers = Array.isArray(d.project.managers) ? d.project.managers.map((m) => ({ ...m })) : [];
  mgrResults.value = mgrResults.value.filter((x) => x.id !== u.id);
  toast(d.message || '已添加协同负责人', 'success');
}
async function removeManager(m) {
  if (m.is_owner) return toast('主负责人不可移除');
  const d = await api.bookingManagerRemove(id.value, m.id);
  project.value = d.project;
  psForm.managers = Array.isArray(d.project.managers) ? d.project.managers.map((x) => ({ ...x })) : [];
  toast(d.message || '已移除协同负责人', 'success');
}

// ============ 审批 ============
async function approve(b) {
  await api.bookingApprove(b.id);
  toast('已批准', 'success');
  load();
}
async function openReject(b) {
  const reason = await new Promise((resolve) => {
    uni.showModal({
      title: '驳回预约', editable: true, placeholderText: '必须填写驳回理由',
      success: (m) => resolve(m.confirm ? (m.content || '').trim() : ''),
    });
  });
  if (!reason) return toast('驳回需要填写理由');
  await api.bookingReject(b.id, { reason });
  toast('已驳回', 'success');
  load();
}
async function cancel(b) {
  if (!(await confirm('确认取消该预约？'))) return;
  await api.bookingCancel(b.id);
  toast('已取消', 'success');
  load();
}
const returnOpen = ref(false);
const returnBusy = ref(false);
const returnTarget = ref(null);
function openReturn(b) {
  returnTarget.value = b;
  returnOpen.value = true;
}
async function submitReturn(payload) {
  if (!returnTarget.value || returnBusy.value) return;
  returnBusy.value = true;
  try {
    await api.bookingComplete(returnTarget.value.id, payload);
    returnOpen.value = false;
    bkOpen.value = false;
    toast('使用完成，归还登记成功', 'success');
    load();
  } finally {
    returnBusy.value = false;
  }
}

// ============ 预约详情（含操作轨迹） ============
const bkOpen = ref(false);
const bkDetail = ref(null);
async function openBookingOne(b) {
  bkOpen.value = true;
  bkDetail.value = null;
  const r = await api.bookingOne(b.id);
  bkDetail.value = { booking: r.booking, logs: r.logs || [] };
}

// ============ 时段总览（甘特数据降级为按资源分组的时段列表） ============
const tlFrom = ref('');
const tlData = ref(null);
const tlGroups = computed(() => {
  if (!tlData.value) return [];
  const map = {};
  for (const b of tlData.value.bookings) {
    if (!map[b.resource_id]) map[b.resource_id] = [];
    map[b.resource_id].push(b);
  }
  return tlData.value.resources
    .filter(matchRes)
    .filter((r) => groupFilter.value === '__all__' || (r.group_name || '') === groupFilter.value)
    .map((r) => ({ resource: r, bookings: map[r.id] || [] }));
});
function onTlDate(e) { tlFrom.value = e.detail.value; loadTimeline(); }
async function loadTimeline() {
  tlData.value = null;
  const p = { days: 7 };
  if (tlFrom.value) p.from = tlFrom.value;
  tlData.value = await api.bookingTimeline(id.value, p);
  if (!tlFrom.value) tlFrom.value = tlData.value.from;
}

onLoad((o) => {
  id.value = Number(o.id);
  initialResourceId.value = Number(o.resource) || 0;
  initialUse.value = o.use === '1';
});
onShow(() => {
  if (!id.value) return;
  load();
  if (tab.value === 'timeline') loadTimeline();
  startPolling();
});
onHide(() => stopPolling());
onUnload(() => {
  stopPolling();
  if (boundaryTimer) clearTimeout(boundaryTimer);
  if (bookingSearchTimer) clearTimeout(bookingSearchTimer);
});
onPullDownRefresh(async () => {
  try {
    await load();
    if (tab.value === 'timeline') await loadTimeline();
  } finally { uni.stopPullDownRefresh(); }
});
onReachBottom(() => {
  if (tab.value === 'bookings') loadBookings(true);
});
</script>

<style lang="scss" scoped>
.head .h-row { display: flex; justify-content: space-between; align-items: center; gap: 14rpx; }
.h-name { font-size: 30rpx; font-weight: 800; color: #172033; flex: 1; }
.h-desc { font-size: 23rpx; color: #687386; margin-top: 8rpx; line-height: 1.55; }
.res .r-head { display: flex; align-items: center; gap: 16rpx; }
.r-icon { width: 58rpx; height: 58rpx; flex: 0 0 58rpx; display: flex; align-items: center; justify-content: center; border-radius: 10rpx; background: #e8f4f0; color: #126b58; font-size: 16rpx; font-weight: 800; }
.r-main { flex: 1; min-width: 0; display: flex; flex-direction: column; }
.r-name { font-size: 27rpx; font-weight: 800; color: #172033; }
.r-sub { font-size: 21rpx; color: #687386; margin-top: 4rpx; }
.r-meta { display: flex; flex-wrap: wrap; gap: 8rpx 16rpx; font-size: 22rpx; color: #586376; margin: 12rpx 0; }
.r-meta .mode { color: #244f9e; }
.usage-tag { border-radius: 999rpx; padding: 2rpx 10rpx; font-size: 21rpx; }
.usage-tag.consumable { color: #92400e; background: #fef3c7; }
.usage-tag.tool { color: #166534; background: #dcfce7; }
.borrow-actions { display: flex; gap: 12rpx; margin-top: 14rpx; }
.borrow-actions .btn { flex: 1; min-width: 0; }
.btn-success { background: #16a34a; color: #fff; border-color: #16a34a; }
.use-choice-list { display: flex; flex-direction: column; gap: 16rpx; margin-top: 18rpx; }
.use-choice {
  display: flex; flex-direction: column; align-items: flex-start; gap: 8rpx;
  width: 100%; margin: 0; padding: 22rpx; border: 1rpx solid #e2e7ee; border-radius: 12rpx;
  background: #fff; color: #0f172a; text-align: left;
}
.use-choice[disabled] { opacity: .5; }
.use-choice::after { border: 0; }
.use-choice-title { font-size: 26rpx; font-weight: 800; }
.use-choice-desc { font-size: 21rpx; line-height: 1.5; color: #687386; }
.consume-tip { margin: 16rpx 0; padding: 18rpx 20rpx; border-radius: 14rpx; background: #f8fafc; color: #475569; font-size: 25rpx; line-height: 1.6; }
.qr-main-label { display: block; font-size: 27rpx; font-weight: 700; color: #334155; }
.qr-required { margin: 12rpx 0 18rpx; padding: 14rpx 18rpx; border-radius: 12rpx; background: #f8fafc; color: #475569; font-size: 24rpx; }
.resource-qr-image { display: block; width: 360rpx; height: 360rpx; margin: 24rpx auto 8rpx; background: #fff; }
.qr-empty { margin-top: 20rpx; padding: 34rpx 18rpx; border: 1rpx dashed #cbd5e1; border-radius: 14rpx; text-align: center; color: #94a3b8; font-size: 24rpx; }
.qr-url { word-break: break-all; }
.qr-actions { display: flex; flex-wrap: wrap; gap: 12rpx; margin-top: 18rpx; }
.qr-btn { flex: 1; min-width: 180rpx; height: 72rpx; font-size: 25rpx; }
.r-ops { display: flex; gap: 14rpx; justify-content: flex-end; margin-top: 12rpx; }
.res-group { margin-bottom: 18rpx; }
.res-filter { margin-bottom: 16rpx; }
.res-search { display: flex; align-items: center; gap: 12rpx; background: #fff; border: 1rpx solid #e2e7ee; border-radius: 12rpx; padding: 0 18rpx; }
.rs-search-mark { position: relative; width: 26rpx; height: 26rpx; flex: 0 0 26rpx; border: 3rpx solid #7a8391; border-radius: 50%; }
.rs-search-mark::after { content: ''; position: absolute; right: -8rpx; bottom: -5rpx; width: 10rpx; height: 3rpx; border-radius: 2rpx; background: #7a8391; transform: rotate(45deg); }
.rs-input { flex: 1; height: 74rpx; font-size: 23rpx; color: #172033; min-width: 0; }
.rs-ph { color: #94a3b8; }
.rs-clear { font-size: 24rpx; color: #94a3b8; padding: 8rpx 4rpx; flex: none; }
.grp-bar { white-space: nowrap; margin-top: 14rpx; }
.grp-chip { display: inline-flex; align-items: center; gap: 8rpx; background: #ffffff; border: 1rpx solid #dfe4eb; color: #586376; font-size: 21rpx; border-radius: 9rpx; padding: 9rpx 18rpx; margin-right: 10rpx; }
.grp-chip.on { background: #e8f4f0; border-color: #9fcbbb; color: #126b58; font-weight: 700; }
.grp-chip .gc-num { font-size: 21rpx; opacity: .75; }
.rg-head { display: flex; align-items: center; flex-wrap: wrap; gap: 10rpx 14rpx; padding: 8rpx 6rpx; }
.rg-name { font-size: 25rpx; font-weight: 800; color: #172033; flex: 1; min-width: 0; }
.rg-count { font-size: 22rpx; color: #94a3b8; flex: none; }
.rg-rename { padding: 6rpx 22rpx; }
.rg-quick { white-space: nowrap; margin-bottom: 14rpx; }
.rg-chip { display: inline-block; background: #eff6ff; color: #2563eb; font-size: 23rpx; border-radius: 24rpx; padding: 8rpx 22rpx; margin-right: 12rpx; }
.btn-sm { height: 72rpx; font-size: 26rpx; }
.mini-btn { background: #eff6ff; color: #2563eb; font-size: 24rpx; border-radius: 26rpx; padding: 10rpx 28rpx; }
.mini-btn.danger { background: #fee2e2; color: #ef4444; }
.mini-btn.success { background: #dcfce7; color: #15803d; }
.booking .b-head { display: flex; justify-content: space-between; align-items: center; gap: 12rpx; }
.b-res { font-size: 29rpx; font-weight: 700; color: #1e293b; flex: 1; }
.b-line { font-size: 24rpx; color: #64748b; margin-top: 8rpx; }
.b-reject { font-size: 23rpx; color: #b91c1c; background: #fef2f2; border-radius: 10rpx; padding: 10rpx 14rpx; margin-top: 10rpx; }
.b-ops { display: flex; gap: 14rpx; justify-content: flex-end; margin-top: 14rpx; }
.done-line { color: #15803d; }
.tl-head { display: flex; align-items: center; gap: 16rpx; margin-bottom: 14rpx; }
.tl-date { display: inline-flex; align-items: center; gap: 6rpx; background: #fff; border: 1rpx solid #e2e8f0; border-radius: 14rpx; padding: 14rpx 24rpx; font-size: 25rpx; color: #2563eb; font-weight: 700; }
.tl-tip { font-size: 22rpx; color: #94a3b8; flex: 1; }
.tl-group { padding: 22rpx 26rpx; }
.tlg-head { display: flex; justify-content: space-between; align-items: center; margin-bottom: 12rpx; }
.tlg-name { font-size: 27rpx; font-weight: 700; color: #1e293b; }
.tlg-count { font-size: 22rpx; color: #94a3b8; }
.tlg-empty { font-size: 23rpx; color: #cbd5e1; padding: 8rpx 0; }
.tl-row { display: flex; align-items: center; gap: 14rpx; padding: 12rpx 0; border-bottom: 1rpx solid #f8fafc; }
.tl-time { font-size: 23rpx; color: #475569; flex: none; width: 210rpx; }
.tl-who { flex: 1; min-width: 0; font-size: 24rpx; color: #334155; }
.conflict { border-radius: 14rpx; padding: 16rpx 20rpx; font-size: 24rpx; margin: 8rpx 0; line-height: 1.6; }
.conflict.ok { background: #f0fdf4; color: #166534; }
.conflict.no { background: #fef2f2; color: #b91c1c; }
.cf-item { font-size: 22rpx; margin-top: 4rpx; }
.bk-head { display: flex; justify-content: space-between; align-items: center; gap: 12rpx; margin-bottom: 12rpx; }
.bk-res { font-size: 30rpx; font-weight: 800; color: #1e293b; flex: 1; }
.log-row { display: flex; flex-wrap: wrap; gap: 10rpx; align-items: center; background: #f8fafc; border-radius: 12rpx; padding: 14rpx 18rpx; margin-top: 10rpx; }
.log-action { font-size: 24rpx; font-weight: 700; color: #2563eb; }
.log-meta { font-size: 22rpx; color: #94a3b8; }
.log-comment { width: 100%; font-size: 23rpx; color: #475569; }
.loading-text { text-align: center; color: #94a3b8; padding: 60rpx 0; font-size: 26rpx; }
.modal-mask { position: fixed; inset: 0; background: rgba(15,23,42,0.45); z-index: 100; display: flex; align-items: center; justify-content: center; padding: 48rpx; }
.modal { width: 100%; background: #fff; border-radius: 24rpx; padding: 32rpx; max-height: 84vh; display: flex; flex-direction: column; }
.modal-title { font-size: 32rpx; font-weight: 800; text-align: center; margin-bottom: 18rpx; }
.modal-scroll { max-height: 58vh; }
.modal-input { background: #f8fafc; border: 1rpx solid #e2e8f0; border-radius: 14rpx; padding: 18rpx 22rpx; font-size: 27rpx; margin-bottom: 14rpx; }
.picker-like { color: #334155; }
.modal-textarea { width: 100%; box-sizing: border-box; background: #f8fafc; border: 1rpx solid #e2e8f0; border-radius: 14rpx; padding: 18rpx 22rpx; font-size: 27rpx; min-height: 140rpx; }
.f-label { font-size: 24rpx; color: #64748b; margin: 10rpx 4rpx; }
.time-row { display: flex; gap: 14rpx; }
.half { flex: 1; }
.switch-row { display: flex; justify-content: space-between; align-items: center; margin: 14rpx 0; font-size: 27rpx; color: #334155; }
.usage-seg { margin-bottom: 18rpx; }
.modal-actions { display: flex; gap: 18rpx; margin-top: 18rpx; }
.modal-btn { flex: 1; height: 80rpx; font-size: 28rpx; }
.modal-complete { margin-top: 16rpx; }
.modal-complete .modal-btn { width: 100%; }

/* ===== 借用登记 / 参与人 / 登记单展示 ===== */
.seg { display: flex; gap: 6rpx; padding: 6rpx; margin-bottom: 14rpx; border-radius: 12rpx; background: #e8ecf2; }
.seg-item { flex: 1; text-align: center; background: transparent; color: #5f6a7b; border-radius: 9rpx; padding: 13rpx 0; font-size: 22rpx; }
.seg-item.on { background: #ffffff; color: #172033; font-weight: 750; box-shadow: 0 2rpx 8rpx rgba(23, 32, 51, 0.07); }
.reg-card { padding: 26rpx 28rpx; }
.temporary-tip { margin-bottom: 18rpx; padding: 14rpx 18rpx; border-radius: 12rpx; background: #eff6ff; color: #1d4ed8; font-size: 23rpx; line-height: 1.6; }
.reg-shot { height: 300rpx; border: 2rpx dashed #cbd5e1; border-radius: 16rpx; display: flex; align-items: center; justify-content: center; overflow: hidden; background: #f8fafc; margin-bottom: 14rpx; }
.reg-shot-img { width: 100%; height: 100%; }
.reg-shot-tip { color: #94a3b8; font-size: 26rpx; }
.reg-submit { margin-top: 20rpx; }
.reg-tip { font-size: 22rpx; color: #94a3b8; margin-top: 14rpx; line-height: 1.6; }
.reg-thumb { width: 200rpx; height: 150rpx; border-radius: 12rpx; margin: 12rpx 0; background: #f1f5f9; }
.return-thumb { width: 200rpx; height: 150rpx; border-radius: 12rpx; margin: 12rpx 0 0 12rpx; background: #f0fdf4; border: 2rpx solid #bbf7d0; }
.reg-photo { width: 100%; border-radius: 12rpx; margin: 12rpx 0; }
.return-photo { border: 2rpx solid #bbf7d0; }
.b-tags { display: flex; gap: 8rpx; flex-shrink: 0; }
.part-row { display: flex; gap: 12rpx; align-items: center; }
.part-input { flex: 1; margin-bottom: 0; }
.part-results { background: #f8fafc; border: 1rpx solid #e2e8f0; border-radius: 12rpx; margin-top: 10rpx; max-height: 280rpx; overflow: hidden; }
.part-item { padding: 16rpx 20rpx; font-size: 25rpx; color: #2563eb; border-bottom: 1rpx solid #f1f5f9; }
.part-item:last-child { border-bottom: none; }
.part-chips { display: flex; flex-wrap: wrap; gap: 10rpx; margin-top: 12rpx; }
.part-chip { padding: 8rpx 18rpx; }
.res-admin-row { display: flex; gap: 14rpx; margin-bottom: 18rpx; }
.res-admin-row .half { flex: 1; height: 76rpx; font-size: 26rpx; }
.join-seg { margin-top: 4rpx; }
.f-hint { font-size: 22rpx; color: #94a3b8; line-height: 1.6; margin-top: 10rpx; }
.r-tags { display: flex; gap: 6rpx; flex-wrap: wrap; justify-content: flex-end; }
.r-meta .live-text { color: #16836b; font-weight: 650; }
.r-meta .live-text.busy { color: #b91c1c; }
.r-live-line { display: flex; flex-wrap: wrap; align-items: center; gap: 8rpx 12rpx; margin: -2rpx 0 12rpx; color: #687386; font-size: 21rpx; }
.r-next-sep { color: #64748b; }
.r-timeline-link { margin-left: auto; color: #2563eb; font-weight: 650; }
.bk-filter-card { padding: 20rpx; margin-bottom: 16rpx; }
.bk-search-row { display: flex; align-items: center; gap: 12rpx; }
.bk-search-input { flex: 1; min-width: 0; height: 68rpx; padding: 0 18rpx; border: 1rpx solid #e2e8f0; border-radius: 12rpx; background: #f8fafc; color: #172033; font-size: 23rpx; }
.bk-search-btn { padding: 13rpx 20rpx; border-radius: 20rpx; background: #eff6ff; color: #2563eb; font-size: 23rpx; }
.bk-status-row { white-space: nowrap; margin-top: 14rpx; }
.bk-filter-chip { display: inline-block; padding: 9rpx 18rpx; margin-right: 8rpx; border: 1rpx solid #dfe4eb; border-radius: 9rpx; background: #fff; color: #586376; font-size: 21rpx; }
.bk-filter-chip.on { border-color: #9fcbbb; background: #e8f4f0; color: #126b58; font-weight: 700; }
.bk-filter-row { display: flex; align-items: center; gap: 8rpx; margin-top: 12rpx; flex-wrap: wrap; }
.bk-pick { padding: 11rpx 14rpx; border: 1rpx solid #e2e8f0; border-radius: 11rpx; background: #f8fafc; color: #586376; font-size: 21rpx; }
.bk-tilde { color: #94a3b8; }
.bk-clear { color: #64748b; font-size: 21rpx; }
.bk-more { width: 100%; height: 76rpx; margin-top: 10rpx; font-size: 25rpx; }
</style>
