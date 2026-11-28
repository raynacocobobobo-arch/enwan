# ENWAN 婚礼拍摄手册 · V7.3

独立仓库，GitHub 为唯一正式数据源。网站及管理后台位于仓库根目录；主分支 main。

## 管理授权
admin.html 使用 GitHub REST API 直连。请创建仅授权 enwan 仓库的 fine-grained personal access token，Repository permissions → Contents: Read and write（Metadata: Read）。不要分享令牌，不要把令牌放入网址、代码或提交；默认勾选「记住此设备」，成功授权后令牌保存在当前浏览器 localStorage；刷新后自动连接，主动退出或令牌失效时清除。取消勾选则仅保留当前页面连接。localStorage 不是加密保险库，同源网页脚本可能读取令牌，因此只在可信设备使用限定 enwan 仓库的令牌。任何额外写权限不需要。

## 数据与删除
迁移快照按 migration-report.json 核验。原图与审查台账使用 Git Blob SHA 与 SHA-256。已删除的文件、旧素材冗余目录及 DND 提交历史均未迁入。永久删除从当前 main 的素材树移除原图及可核实副本，保留阻止误导入的必要标记，不创建备份；Git 历史、外部文件和旧 DND 仓库不在单次删除范围内。批次采用原子提交和非强制更新。禁止重新导入已删除哈希。

## 发布
Settings → Pages → Deploy from a branch → main / (root)。新站及授权操作验收前，旧站不清理。

V7.2：新版入口 admin-v72.html，独立版本脚本文件名以规避旧页面缓存；原 admin.html 保持相同功能。保存授权后回读确认，并显示已记住设备状态。仍不开放匿名写入权限。

V7.3：移除错误的 Token 前缀限制，以 GitHub API 实际授权结果为准。增加独立 QA 分支端到端测试，覆盖真实接口、浏览器连接与刷新、测试图片上传、回收、恢复及永久删除；不操作正式图片。

## V7.4 原版补齐
恢复组标题、规格、注意事项及摄影指导原则。旧版参考图按原始SHA-256排除现有及已彻底删除记录，以独立U编号补入回收站，原始分组关系保留在台账 source_refs/source_group 字段；不自动分配动作卡，不增加正式发布图片。详见 legacy-restoration-report.json。

## V7.5 阅读清理
前台按完整组标题精确去除子项前缀，不误删采访等真正的内部冒号。取消重复预览、简化纯文档来源提示，保留所有原始数据和实际拍摄要求；后台任务下拉按原始组分组，编辑时自动保留原始标题前缀。图片、动作卡、任务编号、项目进度不变。
