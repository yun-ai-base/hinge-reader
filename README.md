# 合页 HINGE · 公开加密阅读器

这是公开的阅读器前端；**不含密文、明文、口令或任何 GitHub 凭据**。

- 在线地址：https://yun-ai-base.github.io/hinge-reader/
- 密文数据源：私有仓库 `yun-ai-base/hinge-intimacy` 中的 `site/content.enc.js` 与 `site/media.enc.js`
- 所有档案内容仍是 AES-256-GCM 密文。打开网站后，需要输入：
  1. 一个仅对该私有仓库有只读权限的 GitHub fine-grained token；
  2. 单独交付的访问口令；
  3. 确认已年满 18 周岁。

## 如何创建只读 token

GitHub → Settings → Developer settings → Personal access tokens → Fine-grained tokens → Generate new token：

- Resource owner：`yun-ai-base`
- Repository access：Only select repositories → `yun-ai-base/hinge-intimacy`
- Repository permissions → Contents：`Read-only`
- 建议设置较短的有效期

不要使用拥有其他仓库或写权限的宽泛 token。不要把 token 写进源码、Issue、提交或截图。

## 安全设计

- token 由阅读者在解锁页输入，只由当前页面发送给 `api.github.com`；
- token 不进入 URL、localStorage、Cookie 或任何服务器日志；默认只留在当前页面内存，成功后清空输入框；
- 公开前端通过 GitHub API 读取加密信封，口令只在浏览器本地派生密钥并解密；
- 公开仓库不包含加密数据本身，未持有私有仓库只读 token 的人无法取得密文；
- 默认不保存任何凭据；刷新、关闭页面或自动锁定会清除内存中的解密结果并撤销临时图片 Blob URL。
- 只有主动勾选「在本设备记住 30 天」并成功解锁后，口令与只读 token 才会用随机不可导出的 AES-GCM 密钥加密保存到当前浏览器的 IndexedDB，最长 30 天。刷新或重新打开时会自动填入，仍需确认 18+ 并点击解锁。手动锁定或「忘记此设备」会删除保存的记录。
- 记住功能是便利性权衡，不是硬件密钥保护：能在此浏览器同源执行脚本、控制设备或使用该浏览器配置的人仍可能使用保存的凭据。共用设备请不要开启。

**仅限授权范围内的私人阅读。** 本公开仓库只是不含内容的阅读器代码，不授予任何内容使用权；请勿传播口令、明文或解锁后的截图。
