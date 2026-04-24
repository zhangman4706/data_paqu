# Ozon 商品分析抓取

这个目录里的脚本用于抓取 `https://data.ozon.ru/app/bestsellers` 页面背后的商品分析接口：

```text
https://data.ozon.ru/p-api/exa-auth/analytics_what_to_sell/what_to_sell
```

脚本会分页请求接口，输出 JSON 数组。默认使用你抓包里同一批类目、按 `sum_gmv desc` 排序，并尽量把接口返回字段归一化为：

```json
{
  "photo": "https://cdn1.ozone.ru/s3/multimedia-1-k/wc100/9266828276.jpg",
  "name": "Брюки широкие Style Driven оверсайз с защипами на резинке",
  "link": "https://www.ozon.ru/product/1761898492",
  "brand": "Style Driven",
  "category1": "Clothing",
  "category3": "裤子",
  "volume": 4.951,
  "sessionCount": "19158",
  "soldCount": "1224",
  "salesDynamics": 18.5,
  "gmvSum": 3190220.5,
  "avgGmv": 2606.389,
  "accessibility": 0.69,
  "avgGmvOnAccDays": 110621.031,
  "avgOrdersOnAccDays": 42.464,
  "sumMissedGmv": 0,
  "avgDeliveryDays": 1.62,
  "pdpToCartConversion": 12.88,
  "salesSchema": "FBO",
  "createDate": "2024-11-19T00:00:00Z",
  "sessionCountSearch": "55880",
  "convToCartSearch": 0.38,
  "buyoutShare": 44.5,
  "advCostShare": 0.4,
  "fboCommission": 0.51,
  "fbsCommission": 0.58,
  "minSellerPrice": 1389.4,
  "nullableSalesDynamics": 18.5,
  "nullableBuyoutShare": 44.5,
  "nullableCreateDate": "2024-11-19T00:00:00Z",
  "sku": "1761898492",
  "nullableStockoutDays": 17,
  "fboCommissionAbsolute": 1655,
  "fbsCommissionAbsolute": 1881,
  "fboNetAmount": 1600,
  "fbsNetAmount": 1374,
  "fboNetRate": 0.49,
  "fbsNetRate": 0.42,
  "currentOpenPrice": 3255
}
```

接口如果返回了脚本未列出的额外字段，也会一起保留在同一个商品对象里，避免遗漏新增指标。

## 使用方式

不要把 Cookie 写进脚本。把浏览器抓包里的整段 Cookie 放到环境变量或本地文件里。

PowerShell 环境变量方式：

```powershell
$env:OZON_COOKIE = '__Secure-ab-group=42; __Secure-user-id=...'
node .\ozon_bestsellers_scraper.js --output .\ozon_bestsellers.json
```

Cookie 文件方式：

```powershell
Set-Content -Path .\.ozon-cookie.txt -Value '__Secure-ab-group=42; __Secure-user-id=...'
node .\ozon_bestsellers_scraper.js --cookie-file .\.ozon-cookie.txt --output .\ozon_bestsellers.json
```

只抓前 2 页测试：

```powershell
node .\ozon_bestsellers_scraper.js --cookie-file .\.ozon-cookie.txt --max-pages 2 --output .\test.json
```

抓取后同时保存成 Excel 可打开的 CSV 表格：

```powershell
node .\ozon_bestsellers_scraper.js --cookie-file .\.ozon-cookie.txt --max-items 1000 --output .\ozon_bestsellers.json --csv .\ozon_bestsellers.csv
```

保存第一页原始响应，方便排查接口字段结构：

```powershell
node .\ozon_bestsellers_scraper.js --cookie-file .\.ozon-cookie.txt --max-pages 1 --debug-response .\debug-response.json
```

## 常用参数

```text
--limit N             每页数量，默认 50
--offset N            起始 offset，默认 0
--max-pages N         最多抓几页，默认一直抓到接口没有下一页
--max-items N         最多抓多少条，例如 1000
--csv PATH            同时保存 CSV 表格文件
--sort FIELD          排序字段，默认 sum_gmv
--sort-order ORDER    asc 或 desc，默认 desc
--categories CSV      指定类目 ID，逗号分隔
--brand-ids CSV       指定品牌 ID，逗号分隔
--payload PATH        使用完整请求体 JSON 文件，脚本仍会自动分页替换 limit/offset
--keep-raw            在每条商品里附加 _raw 原始行
```

## 注意

Cookie 会过期。出现 `401`、`403` 或返回登录页内容时，需要重新从浏览器 DevTools 复制请求 Cookie。

这个接口是登录后的数据接口，请控制请求频率。脚本默认每页之间等待 300ms。

## 表格展示

抓取完成后，直接用浏览器打开：

```text
ozon_bestsellers_viewer.html
```

在页面里选择导出的 `ozon_bestsellers.json`，即可用表格查看商品图片、商品链接、品牌、类目和所有指标。

表格支持：

- 商品图片展示
- 点击商品名打开 Ozon 商品页
- 搜索商品名、品牌、类目、SKU
- 点击表头排序
- 横向滚动查看全部指标
- 导出当前筛选结果为 CSV
