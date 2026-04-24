# Ozon 商品分析抓取说明

这份文档说明如何在**自己的浏览器登录态**下，从 `https://data.ozon.ru/app/bestsellers` 抓取“商品分析 / 所有指标”数据，并导出为：

- 按**大类**分文件夹
- 按**子类**分 CSV 文件
- 可选生成 MySQL 导入 SQL

本文档对应当前目录中的脚本：

- [ozon_scrape_categories_to_csv.js](D:/work/umlink/data_paqu/ozon_scrape_categories_to_csv.js)
- [extract_all_categories_eval.js](D:/work/umlink/data_paqu/extract_all_categories_eval.js)
- [generate_ozon_import_sql.js](D:/work/umlink/data_paqu/generate_ozon_import_sql.js)

## 1. 前提

需要满足这些条件：

- Windows
- Node.js 22+
- Chrome 已登录 `data.ozon.ru`
- Chrome 开启 remote debugging

当前这套流程**不把 Cookie 写进脚本**，而是直接复用你当前 Chrome 的登录态。

## 2. 打开 Chrome 远程调试

先确认 Chrome 允许 remote debugging。

在 Chrome 地址栏打开：

```text
chrome://inspect/#remote-debugging
```

勾选：

```text
Allow remote debugging for this browser instance
```

如果弹窗要求确认，点“允许”。

## 3. 打开 Ozon 商品分析页面

先在浏览器里手动打开并登录：

```text
https://data.ozon.ru/app/bestsellers?locale=zh-Hans
```

确保页面能正常看到“商品分析 / 所有指标”。

## 4. 获取完整类目树

### 方法 A：直接使用已生成文件

如果当前目录里已经有：

- [all_categories.json](D:/work/umlink/data_paqu/all_categories.json)

可以直接跳到下一节。

### 方法 B：重新从页面提取

先确保 Ozon 商品分析页已经打开，再运行：

```powershell
node "D:\SKILL\web-access\scripts\check-deps.mjs"
```

如果出现 Chrome 授权提示，点“允许”。

然后用本地 CDP 代理从页面提取完整类目树。当前仓库里已经包含提取逻辑文件：

- [extract_all_categories_eval.js](D:/work/umlink/data_paqu/extract_all_categories_eval.js)

提取后的输出文件：

- [all_categories.json](D:/work/umlink/data_paqu/all_categories.json)
- [dry_food_categories.json](D:/work/umlink/data_paqu/dry_food_categories.json)
- [all_categories_roots_summary.csv](D:/work/umlink/data_paqu/all_categories_roots_summary.csv)

`all_categories.json` 格式示例：

```json
[
  {
    "id": "91925",
    "categoryId": "43610601",
    "rootName": "宠物用品",
    "name": "干粮",
    "categoryName": "其他动物饲料",
    "path": ["宠物用品", "其他动物的饲料和零食", "其他动物饲料"],
    "isFashion": false
  }
]
```

字段说明：

- `id`: 抓取接口 `what_to_sell` 使用的类目过滤 ID
- `rootName`: 大类名
- `name`: 子类名
- `path`: 类目路径

## 5. 按大类导出 CSV

### 5.1 只跑某一个大类

例如抓取 `Ozon Fresh食品`：

```powershell
node .\ozon_scrape_categories_to_csv.js --categories-file .\all_categories.json --root-filter "Ozon Fresh食品" --out-dir .\ozon_all_category_tables
```

输出结构：

```text
ozon_all_category_tables/
  Ozon_Fresh食品/
    00001_97849_比萨.csv
    00002_96580_冰淇淋.csv
    ...
```

### 5.2 抓取所有大类

```powershell
node .\ozon_scrape_categories_to_csv.js --categories-file .\all_categories.json --out-dir .\ozon_all_category_tables
```

输出结构：

```text
ozon_all_category_tables/
  宠物用品/
  食品/
  服装/
  家具/
  ...
```

### 5.3 断点续跑

脚本默认**跳过已存在文件**，所以可以重复执行同一命令继续补跑。

如果要从指定位置继续：

```powershell
node .\ozon_scrape_categories_to_csv.js --categories-file .\all_categories.json --out-dir .\ozon_all_category_tables --start-at 500 --max-categories 100
```

如果想覆盖已存在文件：

```powershell
node .\ozon_scrape_categories_to_csv.js --categories-file .\all_categories.json --out-dir .\ozon_all_category_tables --no-skip-existing
```

## 6. 抓取参数建议

默认参数已经比较保守，适合真实账号环境：

- `--limit 100`
- `--page-delay-ms 2200`
- `--category-delay-ms 7000`
- `--retry-429-ms 180000`
- `--retry-429-max 8`

如果 Ozon 限流明显，可以进一步放慢：

```powershell
node .\ozon_scrape_categories_to_csv.js --categories-file .\all_categories.json --root-filter "宠物用品" --out-dir .\ozon_all_category_tables --page-delay-ms 4000 --category-delay-ms 12000 --retry-429-ms 300000
```

## 7. 导出的字段

CSV 会优先导出这些字段：

- `photo`
- `name`
- `link`
- `brand`
- `category1`
- `category3`
- `volume`
- `sessionCount`
- `soldCount`
- `salesDynamics`
- `gmvSum`
- `avgGmv`
- `accessibility`
- `avgGmvOnAccDays`
- `avgOrdersOnAccDays`
- `sumMissedGmv`
- `avgDeliveryDays`
- `pdpToCartConversion`
- `salesSchema`
- `createDate`
- `sessionCountSearch`
- `convToCartSearch`
- `buyoutShare`
- `advCostShare`
- `fboCommission`
- `fbsCommission`
- `minSellerPrice`
- `nullableSalesDynamics`
- `nullableBuyoutShare`
- `nullableCreateDate`
- `sku`
- `nullableStockoutDays`
- `fboCommissionAbsolute`
- `fbsCommissionAbsolute`
- `fboNetAmount`
- `fbsNetAmount`
- `fboNetRate`
- `fbsNetRate`
- `currentOpenPrice`

接口如果返回额外字段，也会一起写入 CSV。

## 8. 查看导出结果

可以直接打开 CSV，或者使用本地表格查看器：

- [ozon_bestsellers_viewer.html](D:/work/umlink/data_paqu/ozon_bestsellers_viewer.html)

## 9. 生成数据库导入 SQL

如果要导入 MySQL 表 `kj_ozon_analytics`，运行：

```powershell
node .\generate_ozon_import_sql.js --input-dir .\ozon_all_category_tables --output .\ozon_all_category_tables\import_kj_ozon_analytics.sql --summary .\ozon_all_category_tables\import_summary.json --batch-size 300
```

注意：

- 这个脚本会读取输入目录下所有符合命名规则的 CSV
- 会生成 `INSERT ... ON DUPLICATE KEY UPDATE`
- 会按照目标表的 `varchar` 长度自动截断超长字段

## 10. 常见问题

### 10.1 为什么数据不全

最常见原因：

- 用的是旧的 78 个服装类目，不是完整类目树
- 只抓了某一个 `root-filter`
- 被 Ozon 限流后中断
- 某些子类本身在所选时间窗口没有数据，所以 CSV 只有表头或 0 行

### 10.2 为什么有些 CSV 是 0 行

这通常表示：

- 类目存在，但在当前时间范围内没有热销商品
- 当前筛选条件下接口返回空结果

脚本仍然会保留该文件，表示这个类目已经检查过。

### 10.3 出现 `User has exceeded the rate limit`

说明 Ozon 限流了。处理方式：

1. 先停止抓取
2. 等待一段时间
3. 重新运行原命令，脚本会跳过已存在文件

建议加大延迟：

```powershell
--page-delay-ms 4000
--category-delay-ms 12000
--retry-429-ms 300000
```

### 10.4 出现“发现可疑活动”

说明账号触发风控。不要继续请求接口。先暂停，等恢复后再继续。

## 11. 推荐执行顺序

推荐按这个顺序做：

1. 打开 Ozon 商品分析页并登录
2. 提取完整类目树，生成 `all_categories.json`
3. 先用 `--root-filter` 跑一个大类测试
4. 再分批跑其他大类
5. 最后再生成数据库导入 SQL

## 12. 典型命令汇总

提取全量类目：

```powershell
node "D:\SKILL\web-access\scripts\check-deps.mjs"
```

抓取 `Ozon Fresh食品`：

```powershell
node .\ozon_scrape_categories_to_csv.js --categories-file .\all_categories.json --root-filter "Ozon Fresh食品" --out-dir .\ozon_all_category_tables
```

抓取 `宠物用品`：

```powershell
node .\ozon_scrape_categories_to_csv.js --categories-file .\all_categories.json --root-filter "宠物用品" --out-dir .\ozon_all_category_tables
```

抓取全部大类：

```powershell
node .\ozon_scrape_categories_to_csv.js --categories-file .\all_categories.json --out-dir .\ozon_all_category_tables
```

生成入库 SQL：

```powershell
node .\generate_ozon_import_sql.js --input-dir .\ozon_all_category_tables --output .\ozon_all_category_tables\import_kj_ozon_analytics.sql --summary .\ozon_all_category_tables\import_summary.json --batch-size 300
```
