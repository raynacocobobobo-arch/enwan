# ENWAN 婚礼拍摄手册 · V7.0

独立仓库，GitHub 为唯一正式数据源。网站及管理后台位于仓库根目录；主分支 main。

## 管理授权
admin.html 使用 GitHub REST API 直连。请创建仅授权 enwan 仓库的 fine-grained personal access token，Repository permissions → Contents: Read and write（Metadata: Read）。不要分享令牌，不要把令牌放入网址、代码或提交；页面刷新后重新输入。浏览器内存仅保留当前连接。任何额外写权限不需要。

## 数据与删除
迁移快照按 migration-report.json 核验。原图与审查台账使用 Git Blob SHA 与 SHA-256。已删除的文件、旧素材冗余目录及 DND 提交历史均未迁入。永久删除从当前 main 的素材树移除原图及可核实副本，保留阻止误导入的必要标记，不创建备份；Git 历史、外部文件和旧 DND 仓库不在单次删除范围内。批次采用原子提交和非强制更新。禁止重新导入已删除哈希。

## 发布
Settings → Pages → Deploy from a branch → main / (root)。新站及授权操作验收前，旧站不清理。
