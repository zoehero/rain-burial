# 雨葬 · Rain Burial

一款以水镜山为舞台的第三人称恐怖探索游戏。真白带着姐姐澪寄来的相机进山，在四个章节中寻找失踪的姐姐和六位送灯女的名字。

## 试玩

从 [Releases](https://github.com/zoehero/rain-burial/releases/latest) 下载离线压缩包，解压后用 Edge 或 Chrome 打开「雨葬.html」。进度保存在当前浏览器中。

WASD 移动，Shift 奔跑，C 蹲行，E 调查。右键或 Q 举起相机，左键或空格拍摄。Esc 暂停。

## 本地开发

使用 Node.js 22.12 或更新的兼容版本。在仓库根目录运行以下命令。

```sh
npm ci
npm run dev
```

- `npm test` 检查角色动画切换。
- `npm run build` 生成静态站点到 dist 目录。
- `npm run offline` 在仓库根目录生成包含模型、音乐和结局视频的单文件游戏。

本版基于站点源码 911fc4abe26a801d0ee1b0d9ed8b5eb6004c87e0。public 包含游戏运行资源，legacy 保留旧角色模型。制作工程和原始生成素材另行保存。
