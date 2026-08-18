# Neo Workbench

可移植的工具型界面主题，源自 Skill Panel。它面向有侧栏、数据列表、设置和明确操作的本地工具；目标不是做一张“营销页面”，而是让用户在密集信息里一眼辨认结构、当前位置和可执行操作。

## 核心语言

- **结构可见：** 2px 深色/近黑色边框，直角，组件边界不靠低对比阴影猜测。
- **操作有重量：** 主按钮、输入框和独立控制器用无模糊的硬阴影；hover 时阴影消失并平移，模拟按下。
- **信息保持安静：** 密集表格行静止时不投影；hover 才出现左侧色条，当前行以电蓝色标记。
- **颜色各司其职：** 珊瑚色只表示当前导航和主要操作；电蓝只表示当前检查对象；绿、黄、红只传达健康状态。

这个分工是主题的识别点。不要让珊瑚色同时表示选中、焦点、成功和警告。

## 色彩令牌

| 角色 | 浅色 | 暗黑 |
| --- | --- | --- |
| 画布 | `#f4f1ea` | `#0d1729` |
| 面板 | `#fffdfa` | `#172842` |
| 文字 | `#142033` | `#edf3ff` |
| 结构线 | `#142033` | `#070c16` |
| 主操作 / 当前位置 | `#ff6b5e` | `#ff7466` |
| 当前行 | `#2e6cf6` | `#5a93ff` |
| 健康 | `#166238` | `#9ce0b2` |
| 提示 | `#71470b` | `#ffd77e` |
| 失败 | `#8d2723` | `#ffaaa3` |

字体建议：UI 用 `Space Grotesk` 或系统无衬线；正文用 `Inter`；路径、版本和计数用 `JetBrains Mono` / `Cascadia Mono`。未加载 Web 字体时必须自然降级。

## 接入方式

1. 将 `neo-workbench.css` 复制到目标应用并引入。
2. 在最外层容器添加 `data-neo-workbench="light"` 或 `data-neo-workbench="dark"`。
3. 用 `.nw-*` 基础类构建新页面，或把其中的 token 和交互规则映射到现有组件库。

```html
<main class="nw-app" data-neo-workbench="dark">
  <aside class="nw-sidebar">...</aside>
  <section class="nw-panel">
    <button class="nw-button nw-button--primary">重新扫描</button>
  </section>
</main>
```

## 组件映射

| 场景 | 使用方式 |
| --- | --- |
| 主操作 | `.nw-button.nw-button--primary` |
| 次级操作 / 图标按钮 | `.nw-button` |
| 输入框 / 下拉框 | `.nw-control` |
| 当前导航 | `.nw-nav-item.is-active` |
| 密集数据行 | `.nw-row`；当前项增加 `.is-selected` |
| 状态 | `.nw-status--healthy` / `--warning` / `--danger` |
| 浮层或设置面板 | `.nw-panel.nw-panel--floating` |

## 禁止事项

- 不使用渐变、玻璃拟态、模糊阴影或大圆角。
- 不给每一张卡和每一行都加静态阴影。
- hover 不改变组件的语义色：按钮通过“下压”，数据行通过“边线”反馈。
- 不把红/珊瑚当作错误色；错误保持专属红色状态。
- 不为了主题牺牲键盘焦点、文字对比度、窄屏布局或状态可读性。

## 给 Codex 的复用提示

在新工具的需求中附上这句话即可：

