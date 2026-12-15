# 恩万用户管理 V2 · 部门分组 / 六种权限 / 移动端

**交付性质：可集成前端模块，不是已完成生产接口联调的整站补丁。** 现网用户管理源文件与 47 个权限键的完整映射尚未提供，不猜测接口路径、数据库、权限键值。仅集成用户管理页面，不替换工作台、不改其他业务系统。先在测试环境完成以下适配及验收，禁止直接覆盖生产文件。

## 文件
- user-management.js：无框架依赖的用户管理界面，使用 ES module。按部门分组、搜索、筛选、独立账户编辑、权限说明、按系统分组和内联权限选择、变更确认及版本冲突保护。
- demo.html：虚构数据演示，不连接线上，不允许将演示适配器用于生产。
- test.mjs：纯函数断言，执行 node --experimental-default-type=module --test test.mjs（Node 20+）。

## 权限说明（内部员工）
| 界面类型 | 业务读 | 业务写 | 生产管理 | 金额 | 财务操作 |
| --- | --- | --- | --- | --- | --- |
| 一级管理者 manager1 | 是 | 是 | 是 | 全部 | 授权范围 |
| 二级管理者 manager2 | 是 | 是 | 是 | 否 | 否 |
| 可编辑使用者 editor | 是 | 授权范围 | 否 | 否 | 否 |
| 只读使用者 reader | 是 | 否 | 否 | 否 | 否 |
| 财务使用者 finance | 财务相关 | 仅财务业务 | 否 | 全部（该授权系统） | 授权范围 |
| 不可见 hidden | 否 | 否 | 否 | 否 | 否 |

上述 ID 仅供本 UI 使用，不是现网角色枚举。每个模块独立设置；一级管理者的全系统权限需经现有授权机制逐模块验证，不因部门、职位或 admin 自动授予。甲方 client 与单位隔离、外包 laowu 名单继续走原机制。用户管理本身作为安全敏感模块，须有独立现网管理授权，不能随生产管理权限授予。财务使用者不是生产管理者。

## 生产适配（服务器 AI 执行）
1. 使用现网登录态及原管理员鉴权；查找正在运行的用户管理模板、API、enwan-permissions-v1。备份当前相关源文件和用户授权数据，制作可回滚补丁。
2. 将 user-management.js 放到现有静态目录，按现有路由加载。页面 viewport 必须为 width=device-width, initial-scale=1, viewport-fit=cover；宿主去掉旧六列表格、固定底部返回按钮，仅本页面应用新布局。
3. 使用现网接口写一个适配器（下列为 JS 方法约定，**不是 HTTP 路径**）：

```js
import {mountUserManagement} from './user-management.js';
mountUserManagement(document.querySelector('#user-management-root'), productionAdapter);
```

- listUsers(): Promise<{users: Array<{id:string,name:string,department:string,position:string,identityLabel:string,moneyLabel:string,active:boolean}>}>。人员 ID 为现网稳定唯一标识（必要时安全地字符串化）；部门来自现有人员档案/映射，不得把职位猜作部门。未知部门显示未分部门。identityLabel、moneyLabel 由后端真实授权计算；混合/不确定就明确显示，不虚构。停用账户也要返回；接口错误应抛出，不得用空列表吞掉。
- getUser(id): Promise<{person:上面的人员对象, revision:string, modules:Array<{id:string,name:string,group:string,level:string|null,choices:string[],note?:string}>,profileChoices?:{department?:string[],position?:string[]},canChangeActive?:boolean,canResetPassword?:boolean}>。revision 为现有事务版本或服务端可信版本摘要。modules 使用真实注册模块、按实际功能分类，不列出非模块快捷方式作为可编辑权限。level 为精确匹配后的六类之一，无法无损识别的旧授权返回 null 并保留。choices 只能返回该模块实际可由后端执行且当前操作者可授予的级别；不支持时传 []。不得把所有模块都默认开放六种。部门及职位可修改时才返回真实可选值。
- saveUser(id, {revision,permissions:[{moduleId,level}],profile:{department?,position?},active?}): Promise。只修改明确提交的字段和模块；后端重新鉴权、核对 revision、白名单及授权上限，在同一事务内更新并校验，不得默默降级、覆盖未知权限或修改其他模块。错误/冲突抛出异常。请求必须使用现网 CSRF 防护。禁止从浏览器传来的身份直接提升权限。
- openCreate(): Promise，可选。复用原新增账户/人员映射流程，默认最小权限；完成后刷新。openPasswordReset(id): Promise，可选。复用原密码重置流程，不返回明文密码。goBack(): 可选，复用原返回工作台行为。
- 禁止向前端传原始密码、令牌、全量用户文件。错误信息不要包含敏感数据。

4. 建立真实权限键映射表：逐个核对现有角色 admin/viewer/client、模块三态、专项键、金额键、单位键的生效规则，确认 47 个去重键及 CRM 导出的实际语义。映射按每个模块单独制定，必须保持未变更的授权及共享键关联；若某个级别无法独立、安全表示，则从 choices 排除。若需要修改共享基础角色或影响其他系统，拒绝该变更并说明；未经明确授权不迁移整个权限库。旧自定义授权不得自动归类或自动升级。
5. 金额、生产管理及财务写入必须由后端路由/API 真正拦截，覆盖列表、详情、导出、附件、统计、缓存及直接 URL；只隐藏页面字段不算通过。现有系统未支持独立财务/管理控制的，不能显示该选项为已实现。
6. 服务器完成适配后，提供实际变更文件、权限键映射、测试结果与回滚方式，确认再切换生产。不要提交真实用户数据、数据库、密钥。

## 验收
- 对比更新前后账户数量、稳定 ID、部门映射、停用状态、原授权；未操作的用户/模块必须完全不变。
- 企业微信 iOS/Android，320/375/390/430 CSS px：人员姓名不竖排、无需横滑；长部门/模块名正常换行；点击权限在模块下方展开；搜索、折叠、编辑、取消、保存、刷新正常；底部按钮不遮挡内容。
- 旧自定义权限保留；无权限、只读、编辑、两级管理、财务分别测试允许/拒绝；甲方/外包原有隔离不变。
- 二级管理者、编辑、只读通过接口/导出/统计均不可读敏感金额；财务不可操作生产；不可见直接 URL/API 拒绝。
- 低权限用户不能进入用户管理或自我提权；不可停用最后一个最高权限管理员；权限变更、密码重置、状态变更写审计日志；并发保存冲突不覆盖。
- 账户加载失败提示重试而非空名单；保存失败保留草稿；取消不写入；无变更不发保存请求。

## 本地演示
在本目录执行 python3 -m http.server 8080，浏览器打开 http://127.0.0.1:8080/demo.html。仅虚构数据，刷新即重置。
