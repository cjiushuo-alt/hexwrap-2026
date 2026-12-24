# HEXWRAP 2026 · 海斗专属年度报告（15页免费公网版）

访客打开你的网址、选大区并输入召唤师 ID（如 `猫猫头#47921`）或 WeGame/掌盟 UID，直接生成 15 页 2026 海克斯大乱斗年度报告，支持专属短链分享、单张 3:4 小红书高清卡片、15 张 ZIP 打包与超长总结图一键导出。

---

## GitHub + Render 永久免费上线（约 3 分钟）

### 第 1 步：把项目推送到你的 GitHub 仓库
在 GitHub 新建一个空仓库（例如 `hexwrap-2026`），然后在本项目目录下运行：
```bash
git init -b main
git config user.name "你的GitHub昵称"
git config user.email "你的个人GitHub邮箱"
git add .
git commit -m "init: hexwrap 2026"
git remote add origin https://github.com/你的用户名/hexwrap-2026.git
git push -u origin main
```

### 第 2 步：在 Render 一键部署（免费 HTTPS 公网域名）
1. 用 GitHub 账号登录 [https://dashboard.render.com](https://dashboard.render.com)
2. 点击 **New + → Blueprint**（直接读取本仓库的 `render.yaml` 自动配置！）
3. 选中刚才推送的 `hexwrap-2026` 仓库，点 **Apply**
4. Render 会自动分配 `ADMIN_SECRET` 并在 1–2 分钟内给你一个永久 HTTPS 网址，例如：`https://hexwrap-2026.onrender.com`

> 也可以选 **Railway**（已内置 `railway.json`）或任意支持 **Docker** 的云服务器（已内置 `Dockerfile`）。

### 第 3 步：填入查战绩凭据（仅站长配一次，访客零门槛直查）
上线后有两种方式填入凭据（任选其一即可）：
- **方式 A（推荐，重启不丢）**：在 Render 控制台该服务的 **Environment** 页面填入环境变量：
  - 查国服（Mac 最方便）：填 `WEGAME_COOKIE`（登录 `wegame.com.cn/helper/lol/v2/index.html` 后 `Option+Command+I` → Network 复制请求头 `Cookie`）
  - 查国服（含完整海克斯符文）：填 `SGP_TOKEN`
  - 查外服（韩/日/台/美/欧）：填 `RIOT_API_KEY`（`developer.riotgames.com` 免费获取）
- **方式 B（热更新，免重启）**：访问 `https://你的域名/?admin=1`（普通访客看不到站长入口），输入 Render 生成的 `ADMIN_SECRET` 即可在线热更新 Cookie / Token！

> 如果你在 Windows/开着 LOL 客户端的电脑上想一键刷新国服 SGP Token：
> ```bash
> npm run sync-token -- https://你的域名 你的ADMIN_SECRET
> ```

---

## 分享链接格式
- 站长主页（别人打开直接输 UID 查）：`https://你的域名/`
- 带大区与 UID 自动查询：`https://你的域名/?uid=猫猫头%2347921&server=HN1`
- 好友专属报告短链：`https://你的域名/?r=<shareId>`
- 隐藏站长后台入口：`https://你的域名/?admin=1`
