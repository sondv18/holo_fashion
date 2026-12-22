// SPDX-License-Identifier: GPL-3.0-or-later
// Bản dịch tiếng Anh của module Hướng dẫn. Khóa = câu tiếng Việt gốc (như packages/shared/src/i18n/en).
// Để riêng trong module để chép sang app HOLO khác chỉ cần chép cả thư mục onboarding/.
const en: Record<string, string> = {
  // Giao diện chung
  'Hướng dẫn': 'Guide',
  'Hướng dẫn màn này': 'Guide for this screen',
  'Tiếp': 'Next',
  'Trước': 'Back',
  'Xong': 'Done',
  'Đóng': 'Close',
  'Bước {current}/{total}': 'Step {current}/{total}',
  'Xem': 'Start',
  'Xem lại': 'Replay',
  'Đã xem': 'Viewed',
  'Có cập nhật': 'Updated',
  'Mới': 'New',
  'Tất cả hướng dẫn': 'All guides',
  'Hướng dẫn từng bước': 'Step-by-step guides',
  'Bấm "Xem" để được chỉ từng bước ngay trên màn hình. Chỉ liệt kê các màn tài khoản của bạn được dùng.':
    'Click "Start" for an on-screen walkthrough. Only screens your account can use are listed.',
  'Hiện lại hướng dẫn cho người mới': 'Show beginner guides again',
  'Đã bật lại hướng dẫn cho người mới.': 'Beginner guides are back on.',
  'Bật hướng dẫn và mẹo trên màn hình': 'Show on-screen guides and tips',
  'Tắt thì không tự hiện hướng dẫn, ẩn nút ❓ và danh sách việc cần làm. Lưu riêng trên máy này cho tài khoản của bạn.':
    'When off, guides no longer start on their own and the ❓ button and to-do list are hidden. Saved on this device for your account.',
  'Hướng dẫn đang tắt. Bật lại để dùng nút ❓ và danh sách việc cần làm.': 'Guides are turned off. Turn them on to use the ❓ button and the to-do list.',
  'Hướng dẫn đã bị tắt khi đóng gói phần mềm.': 'Guides were disabled when this build was made.',
  'Hướng dẫn nhanh (văn bản)': 'Quick guide (text)',
  'Bản hướng dẫn dạng chữ hiện có bằng tiếng Việt.': 'The text guide is currently available in Vietnamese only.',
  'Không mở được hướng dẫn trên màn này.': 'Could not open the guide on this screen.',
  'Màn này chưa có hướng dẫn từng bước. Xem tất cả hướng dẫn?': 'This screen has no walkthrough yet. See all guides?',
  // Checklist
  'Việc cần làm để bắt đầu': 'Getting started',
  'Bấm một việc để được hướng dẫn từng bước.': 'Click a task for a step-by-step walkthrough.',
  '{done}/{total} việc': '{done}/{total} tasks',
  'Thu gọn': 'Collapse',
  'Mở rộng': 'Expand',
  'Ẩn': 'Hide',
  'Hiện danh sách việc cần làm': 'Show the to-do list',
  'Đã ẩn danh sách việc cần làm. Mở lại ở trang Hướng dẫn.': 'To-do list hidden. Reopen it from the Guide page.',
  'Tuyệt vời! Bạn đã hoàn thành các bước bắt đầu.': 'Great! You have finished getting started.',
  'Có gì mới': "What's new",
  'Điền thông tin thương hiệu': 'Fill in brand details',
  'Tạo mẫu đầu tiên': 'Create your first style',
  'Nhận hàng lô gia công đầu tiên': 'Receive your first production batch',
  'Lập drop và định giá': 'Plan a drop and set prices',
  'Ghi đơn online đầu tiên': 'Record your first online order',
  'In phiếu đóng gói': 'Print a packing slip',
  // Tour: Chào mừng
  'Chào mừng đến HOLO Fashion': 'Welcome to HOLO Fashion',
  'Làm quen menu, màn Hôm nay và danh sách việc cần làm.': 'Get to know the menu, the Today screen and the to-do list.',
  'Hướng dẫn sẽ đi lần lượt qua các màn chính, theo đúng thứ tự làm hàng: mẫu → vật tư → may → nhập kho → bán → giao. Bấm "Tiếp" để xem, "Bỏ qua" để dừng; mở lại và tiếp tục bất cứ lúc nào ở mục Hướng dẫn.':
    'This guide walks through the main screens in the order you make and sell clothes: styles → materials → production → stock → sales → shipping. Click "Next" to continue, "Skip" to stop; reopen and resume any time from the Guide page.',
  'Menu chính': 'Main menu',
  'Các màn được chia theo nhóm: Bán hàng, Sản phẩm, Kho, Quản trị. Bạn chỉ thấy các màn mà tài khoản được phép dùng.':
    'Screens are grouped into Sales, Products, Stock and Admin. You only see the screens your account is allowed to use.',
  'Màn Hôm nay': 'The Today screen',
  'Đơn mới, doanh thu, lãi gộp và COD chưa về trong ngày. Mở app là thấy ngay việc cần làm.':
    "Today's new orders, revenue, gross profit and uncollected COD. Open the app and see what needs doing.",
  'Danh sách 6 việc tự đánh dấu khi bạn làm xong (tính từ dữ liệu của thương hiệu). Bấm một việc để được hướng dẫn từng bước.':
    "Six tasks that tick themselves off as you complete them (based on your brand's data). Click a task for a step-by-step walkthrough.",
  'Đơn cần đóng gói': 'Orders to pack',
  'Đơn đã chốt chờ gửi đi. Bấm "In phiếu" để in phiếu đóng gói cho cả loạt.': 'Confirmed orders waiting to ship. Click "Print slips" to print packing slips for all of them.',
  'Cần trợ giúp?': 'Need help?',
  'Nút ❓ ở góc màn hình mở hướng dẫn từ màn đang xem đến hết, hoặc chỉ màn đó. Trang Hướng dẫn trong menu cho xem lại toàn bộ hoặc tiếp tục từ chỗ dừng.':
    'The ❓ button in the corner runs the guide from the current screen to the end, or just this screen. The Guide page in the menu replays everything or resumes where you stopped.',
  // Tour: Thông tin thương hiệu
  'Thông tin thương hiệu': 'Brand details',
  'Tên, số điện thoại, địa chỉ in trên phiếu đóng gói và hóa đơn.': 'Name, phone and address printed on packing slips and receipts.',
  'Điền số điện thoại, địa chỉ gửi hàng, mã số thuế và lời chào cuối phiếu. Các thông tin này được in trên phiếu đóng gói và hóa đơn.':
    'Enter your phone, return address, tax code and closing message. These are printed on packing slips and receipts.',
  'Lưu cài đặt': 'Save settings',
  'Bấm "Lưu cài đặt" sau khi sửa. Việc này trong danh sách tự đánh dấu xong khi đã có số điện thoại hoặc địa chỉ.':
    'Click "Save settings" after editing. This task is ticked off once a phone number or address is saved.',
  // Tour: Mẫu
  'Mẫu thiết kế': 'Styles',
  'Mẫu': 'Styles',
  'Tạo mẫu, khai báo màu – size, tech pack, thông số, định mức và giá vốn.': 'Create styles with colours and sizes, tech packs, measurements, bill of materials and cost.',
  'Tạo mẫu mới': 'Create a style',
  'Mỗi mẫu có mã, tên, bộ sưu tập, giá bán dự kiến, danh sách màu và size. Phần mềm tự sinh mã kho cho từng màu – size.':
    'Each style has a code, name, collection, planned price, colours and sizes. A stock code is generated for every colour and size.',
  'Tìm và lọc mẫu': 'Search and filter styles',
  'Gõ mã, tên hoặc bộ sưu tập; lọc theo trạng thái (đang phát triển, sẵn sàng sản xuất, đang bán...).':
    'Type a code, name or collection; filter by status (in development, ready for production, on sale...).',
  'Mở một mẫu': 'Open a style',
  'Bấm vào một mẫu để xem chi tiết. Hướng dẫn sẽ tự đi tiếp khi mẫu mở ra.': 'Click a style to see its details. The guide continues once it opens.',
  'Chi tiết mẫu': 'Style details',
  'Mã kho theo màu – size, tiến độ 6 bước, file tech pack theo phiên bản, bảng thông số (POM) có dung sai, và định mức vải, phụ liệu, công may để ra giá vốn dự tính.':
    'Stock codes per colour and size, 6-step progress, versioned tech pack files, a measurement chart (POM) with tolerances, and the bill of fabric, trims and labour that gives the estimated cost.',
  'Đặt may từ mẫu': 'Order production from a style',
  'Mẫu đã chốt thì tạo lô gia công ngay tại đây: nhập số lượng theo từng màu – size.': 'When a style is final, create a production batch right here: enter quantities per colour and size.',
  // Tour: Vật tư
  'Vật tư & phụ liệu': 'Materials & trims',
  'Vật tư': 'Materials',
  'Danh mục vải, phụ liệu; nhập vật tư vào kho để lô may tự trừ.': 'Your fabrics and trims; receive them into stock so batches deduct them automatically.',
  'Thêm vật tư': 'Add a material',
  'Vải, nhãn, chỉ, túi, tem... mỗi loại một dòng với đơn vị tính (mét, cái, cuộn) và số lượng đặt tối thiểu.':
    'Fabric, labels, thread, bags, tags... one line each, with a unit (metre, piece, roll) and minimum order quantity.',
  'Nhập vật tư': 'Receive materials',
  'Mua vải, phụ liệu về thì tạo phiếu nhập kho. Giá vốn vật tư dùng để tính giá thành từng lô may.':
    'When fabric and trims arrive, create a stock receipt. Material cost is used to cost each production batch.',
  'Tồn vật tư': 'Material stock',
  'Số lượng còn trong kho. Khi nhận hàng một lô gia công, vật tư theo định mức được trừ tự động.':
    'Quantity left in stock. When a batch is received, materials are deducted automatically according to the bill of materials.',
  // Tour: Lô gia công
  'Lô gia công': 'Production batches',
  'Đặt xưởng may, theo dõi công đoạn, nhận hàng và QC, ra giá vốn thực.': 'Order from a workshop, track stages, receive and QC, get the actual cost.',
  'Tạo lô gia công': 'Create a batch',
  'Chọn mẫu, xưởng, ngày hẹn và số lượng theo từng màu – size. Vật tư cần cho lô được tính từ định mức.':
    'Pick a style, workshop, due date and quantity per colour and size. The materials needed are calculated from the bill of materials.',
  'Mở một lô': 'Open a batch',
  'Bấm vào một lô để xem công đoạn và nhận hàng. Hướng dẫn sẽ tự đi tiếp khi lô mở ra.': 'Click a batch to see its stages and receive it. The guide continues once it opens.',
  'Công đoạn': 'Stages',
  'Cắt may, in, hoàn thiện, đóng gói: đánh dấu từng công đoạn khi xưởng làm xong để biết lô đang ở đâu.':
    'Cut & sew, print, finishing, packing: mark each stage as the workshop completes it so you know where the batch is.',
  'Nhận hàng & QC': 'Receive & QC',
  'Đếm số đạt và lỗi, đo kiểm theo thông số. Hàng đạt tự vào kho theo màu – size, vật tư tự trừ, ra giá vốn thực từng cái.':
    'Count passed and defective pieces and measure against the spec. Passed pieces go into stock per colour and size, materials are deducted, and you get the actual cost per piece.',
  // Tour: Kho
  'Nhập kho và tồn kho': 'Receiving and stock',
  'Nhập kho & tồn': 'Receiving & stock',
  'Phiếu nhập vật tư, hàng mua sẵn; xem tồn theo màu – size và mã sắp hết.': 'Receipts for materials and bought-in goods; stock per colour and size and what is running low.',
  'Tạo phiếu nhập': 'Create a receipt',
  'Nhập vải, phụ liệu hoặc hàng mua sẵn từ nhà cung cấp: chọn mã, số lượng, giá nhập rồi "Xác nhận nhập kho". Hàng may xong vào kho qua bước nhận lô gia công.':
    'Receive fabric, trims or bought-in goods from a supplier: pick items, quantities and costs, then "Confirm receipt". Finished garments enter stock when you receive a production batch.',
  'Danh sách phiếu nhập': 'Receipts',
  'Phiếu nháp có thể sửa tiếp; phiếu đã nhập kho không sửa được, chỉ hủy (tồn kho được trả lại).':
    'Drafts can still be edited; confirmed receipts cannot be edited, only cancelled (stock is reversed).',
  'Tồn kho': 'Stock',
  'Số mã hàng, giá trị tồn theo giá vốn và số mã đã hết hoặc âm.': 'Number of items, stock value at cost and items out of stock or negative.',
  'Mã sắp hết': 'Running low',
  'Đánh dấu "Chỉ hàng hết / âm" để biết size nào cần may thêm. Bấm vào một dòng để xem thẻ kho (lịch sử nhập, xuất).':
    'Tick "Only out of stock / negative" to see which sizes need restocking. Click a row for its stock card (in/out history).',
  // Tour: Drop
  'Drop & định giá': 'Drops & pricing',
  'Drop': 'Drops',
  'Gom mẫu vào một đợt mở bán, định giá, tính lãi và điểm hòa vốn trước khi bán.': 'Group styles into a launch, set prices, and see profit and break-even before you sell.',
  'Tạo drop': 'Create a drop',
  'Mỗi đợt mở bán là một drop: mã, tên, ngày mở bán và số suất pre-order.': 'Each launch is a drop: code, name, launch date and number of pre-order slots.',
  'Mở một drop': 'Open a drop',
  'Bấm vào một drop để định giá. Hướng dẫn sẽ tự đi tiếp khi drop mở ra.': 'Click a drop to price it. The guide continues once it opens.',
  'Định giá từng mẫu': 'Price each style',
  'Nhập giá bán và số lượng dự kiến: phần mềm tính markup, biên lãi, lãi ròng khi bán thẳng, pre-order, qua sàn và điểm hòa vốn.':
    'Enter price and planned quantity: markup, margin, net profit for direct, pre-order and marketplace sales, and break-even are calculated.',
  'Dự báo và thực tế': 'Forecast and actual',
  'Tổng vốn, chi phí chụp ảnh, quảng cáo, quà KOL và lãi ròng dự kiến; bên cạnh là số đã bán thực tế để so sánh.':
    'Total investment, photo shoot, ads, KOL gifts and expected net profit, next to actual sales for comparison.',
  // Tour: Đơn online
  'Đơn online & giao hàng': 'Online orders & shipping',
  'Đơn online': 'Online orders',
  'Nhận đơn từ Instagram, Facebook, TikTok, Shopee...; chốt đơn, in phiếu, giao đi, theo dõi COD.': 'Take orders from Instagram, Facebook, TikTok, Shopee...; confirm, print slips, ship and track COD.',
  'Tạo đơn': 'Create an order',
  'Ghi đơn từ mọi kênh: chọn kênh bán, khách, mã hàng, loại đơn (thường, pre-order, tặng KOL, đổi size) và cách trả (COD, cọc, đã trả).':
    'Record orders from any channel: pick the channel, customer, items, order type (normal, pre-order, KOL gift, exchange) and payment (COD, deposit, paid).',
  'Tìm và lọc đơn': 'Search and filter orders',
  'Tìm theo số đơn, tên, số điện thoại, mã vận đơn; lọc theo trạng thái, kênh, thanh toán, drop và ngày.':
    'Search by order number, name, phone or tracking number; filter by status, channel, payment, drop and date.',
  'Mở một đơn': 'Open an order',
  'Tích chọn nhiều đơn để in phiếu đóng gói hàng loạt. Bấm vào một đơn để xem và xử lý; hướng dẫn sẽ tự đi tiếp khi đơn mở ra.':
    'Tick several orders to print packing slips in bulk. Click an order to view and process it; the guide continues once it opens.',
  'Chốt đơn và giao hàng': 'Confirm and ship',
  '"Chốt đơn" trừ kho; "Giao đi" nhập hãng vận chuyển, mã vận đơn; khách nhận hàng thì bấm "Thành công". In phiếu đóng gói ngay tại đây.':
    '"Confirm" deducts stock; "Ship" records the carrier and tracking number; when the customer receives it, click "Delivered". Print the packing slip right here.',
  // Tour: Bán tại quầy
  'Bán tại quầy': 'In-store sales',
  'Bán ở cửa hàng, pop-up: quét mã, chọn khách, thanh toán và in hóa đơn.': 'Sell in a shop or pop-up: scan, pick a customer, take payment and print a receipt.',
  'Mở ca trước khi bán': 'Open a shift before selling',
  'Nhập tiền mặt đang có trong két rồi bấm "Mở ca". Hướng dẫn sẽ tự đi tiếp khi ca đã mở.': 'Enter the cash in the drawer and click "Open shift". The guide continues once the shift is open.',
  'Tìm hàng (F3)': 'Find items (F3)',
  'Quét mã vạch trên tem hoặc gõ mã, tên mẫu, màu, size (không cần dấu) rồi Enter để thêm vào đơn. Phím F3 đưa con trỏ về ô này.':
    'Scan the tag barcode or type a code, style name, colour or size (accents optional), then Enter to add it. F3 jumps back to this box.',
  'Nhiều đơn cùng lúc (F2)': 'Several orders at once (F2)',
  'Mỗi tab là một đơn đang bán dở. F2 tạo đơn mới, Ctrl+Tab chuyển đơn: khách đang thử đồ vẫn phục vụ được khách khác.':
    'Each tab is an open order. F2 starts a new one, Ctrl+Tab switches: serve another customer while one is still trying things on.',
  'Giỏ hàng': 'Cart',
  'Sửa số lượng (+/-), bấm vào đơn giá để giảm giá hoặc sửa giá dòng. Mũi tên ↑↓ chọn dòng, Delete xóa dòng.':
    'Change quantity (+/-), click the unit price to discount or change it. Arrow keys ↑↓ select a line, Delete removes it.',
  'Chọn khách (F4)': 'Choose customer (F4)',
  'Gắn khách để tích lũy, bán giá sỉ hoặc ghi nợ. Không chọn = khách lẻ.': 'Attach a customer for loyalty, wholesale prices or credit. None = walk-in customer.',
  'Tổng tiền và giảm giá đơn (F8)': 'Total and order discount (F8)',
  'Kiểm tra số tiền khách cần trả. F8 giảm giá cả đơn; vượt hạn mức sẽ cần quản lý nhập PIN.': 'Check the amount due. F8 discounts the whole order; going over the limit needs a manager PIN.',
  'Thanh toán (F9)': 'Pay (F9)',
  'Tiền mặt (tự tính tiền thừa), chuyển khoản VietQR, thẻ, kết hợp hoặc ghi nợ. Thanh toán xong hóa đơn được in.':
    'Cash (change calculated), VietQR transfer, card, mixed or on credit. The receipt prints once paid.',
  'In lại đơn trước (F10)': 'Reprint last receipt (F10)',
  'Khách cần thêm một bản hóa đơn? Bấm đây hoặc F10.': 'Customer needs another copy? Click here or press F10.',
  'Phím tắt': 'Shortcuts',
  'Các phím tắt luôn hiện ở đây. Thuộc vài phím là bán nhanh hơn nhiều.': 'Shortcuts are always shown here. Learning a few makes selling much faster.',
  // Tour: Báo cáo
  'Báo cáo': 'Reports',
  'Doanh thu, lãi gộp, công nợ, đơn hủy; xuất Excel.': 'Revenue, gross profit, receivables, voided sales; export to Excel.',
  'Các loại báo cáo': 'Report types',
  'Doanh thu và lãi gộp, công nợ khách hàng, đơn hủy. Lãi theo từng drop xem ở màn Drop & định giá.':
    'Revenue and gross profit, customer receivables, voided sales. Profit per drop is on the Drops & pricing screen.',
  'Khoảng ngày và cách nhóm': 'Date range and grouping',
  'Chọn hôm nay, tuần, tháng hoặc khoảng tùy ý; nhóm theo ngày, sản phẩm, danh mục, thu ngân hoặc hình thức thanh toán.':
    'Choose today, this week, this month or a custom range; group by day, product, category, cashier or payment method.',
  'Số liệu tổng': 'Totals',
  'Doanh thu thuần, lãi gộp, bán ghi nợ và đơn hủy trong khoảng đã chọn.': 'Net revenue, gross profit, credit sales and voids in the selected range.',
  'Xuất Excel / CSV': 'Export Excel / CSV',
  'Tải báo cáo về máy để gửi kế toán hoặc lưu trữ.': 'Download the report for your accountant or records.',
  // Tour: In hóa đơn quầy
  'In hóa đơn quầy': 'Printing in-store receipts',
  'Khổ giấy, in im lặng, in lại hóa đơn đã bán tại quầy.': 'Paper size, silent printing, reprinting in-store receipts.',
  'Cài đặt in': 'Print settings',
  'Chọn khổ giấy 80 mm hoặc 58 mm. Bật "In im lặng" để in thẳng ra máy in mặc định, không hiện hộp thoại.':
    'Choose 80 mm or 58 mm paper. Turn on "Silent printing" to print straight to the default printer without a dialog.',
  'In lại hóa đơn đã bán': 'Reprint a past receipt',
  'Bấm vào một đơn để xem chi tiết và in lại. Ở màn bán tại quầy, F10 in lại đơn vừa bán.': 'Click a sale to see it and reprint. On the in-store sales screen, F10 reprints the last sale.',
  // Tour: Mã hàng & giá, Khách hàng
  'Khách hàng và công nợ': 'Customers and debts',
  'Khách hàng': 'Customers',
  'Tìm khách, xem sổ công nợ và lịch sử mua, thu nợ, thêm khách mới.':
    'Find customers, view the debt ledger and purchase history, collect debts, add new customers.',
  'Tìm khách': 'Find a customer',
  'Gõ tên, số điện thoại hoặc mã khách (không cần dấu). Đánh dấu "Chỉ khách đang nợ" để xem ai còn nợ.':
    'Type a name, phone number or customer code (accents optional). Tick "Only customers with debt" to see who still owes.',
  'Thêm khách': 'Add customer',
  'Danh sách khách': 'Customer list',
  'Mỗi dòng có nhóm giá, hạn mức nợ và số đang nợ. Bấm một khách để xem chi tiết; hướng dẫn tự đi tiếp khi chi tiết mở ra.':
    'Each row shows the price group, credit limit and current debt. Click a customer to see details; the guide moves on when they open.',
  'Sổ công nợ và thu nợ': 'Debt ledger and collection',
  'Số đang nợ, hạn mức, sổ công nợ từng lần phát sinh và lịch sử mua hàng. Khách trả nợ thì bấm "Thu nợ" và in phiếu thu.':
    'Current debt, credit limit, every ledger entry and the purchase history. When the customer pays, click "Collect debt" and print the receipt.',
  'Tên, số điện thoại, địa chỉ, nhóm giá (khách lẻ hoặc đại lý, shop sỉ); quản lý đặt được hạn mức nợ và nợ đầu kỳ.':
    'Name, phone, address, price group (retail customer or reseller, wholesale shop); managers can set a credit limit and opening debt.',
  'Mã hàng và giá': 'Item codes and prices',
  'Mã hàng & giá': 'Item codes & prices',
  'Mã kho từng màu – size sinh từ mẫu, giá bán, mã vạch; thêm hàng ngoài mẫu, nhập từ Excel.':
    'Stock codes per colour – size generated from styles, prices, barcodes; add non-style items, import from Excel.',
  'Mã hàng, danh mục, đơn vị': 'Item codes, categories, units',
  'Mỗi màu – size của một mẫu là một mã hàng, tự sinh khi khai báo mẫu. Ở đây sửa giá bán, mã vạch, danh mục và đơn vị tính.':
    'Each colour – size of a style is an item code, generated when the style is set up. Here you edit selling prices, barcodes, categories and units.',
  'Tìm và lọc': 'Search and filter',
  'Gõ tên (không dấu), mã hàng hoặc quét mã vạch; lọc theo danh mục, đang bán hoặc ngừng bán. Mã thuộc mẫu không xóa riêng được, chỉ chuyển sang ngừng bán.':
    'Type a name (accents optional), item code or scan a barcode; filter by category, active or discontinued. Codes belonging to a style cannot be deleted on their own, only discontinued.',
  'Nhập nhiều mã hàng từ Excel': 'Import many items from Excel',
  'Tải file mẫu, điền danh sách hàng, xem trước rồi nhập một lần. Hợp với hàng nhập sẵn bán kèm như túi, phụ kiện.':
    'Download the template, fill in your items, preview, then import in one go. Handy for ready-made add-ons such as bags and accessories.',
  'Thêm hàng ngoài mẫu': 'Add a non-style item',
  'Hàng không qua thiết kế, gia công (phụ kiện, túi, quà tặng) thì thêm thẳng ở đây. Hướng dẫn sẽ tự đi tiếp khi form hiện ra.':
    'Items that do not go through design and production (accessories, bags, gifts) are added directly here. The guide moves on when the form appears.',
  'Thông tin mã hàng': 'Item details',
  'Nhập tên, đơn vị cơ bản và giá bán lẻ; có thể thêm đơn vị quy đổi, mỗi đơn vị một mã vạch, giá sỉ. Bấm Lưu khi xong.':
    'Enter the name, base unit and retail price; you can add conversion units, a barcode per unit and a wholesale price. Click Save when done.',
  // Hành trình
  'Hướng dẫn đầy đủ': 'Complete walkthrough',
  'Đi lần lượt qua các màn chính, từ cài đặt, mẫu, may hàng tới bán online, giao hàng và xem báo cáo.':
    'Goes through the main screens in order, from settings, styles and production to online sales, shipping and reports.',
  'Hôm nay': 'Today',
  'Cài đặt': 'Settings',
  'Tiếp: {screen} →': 'Next: {screen} →',
  'Màn {screen}/{screens} · Bước {current}/{total}': 'Screen {screen}/{screens} · Step {current}/{total}',
  'Bỏ qua': 'Skip',
  'Dừng hướng dẫn': 'Stop the guide',
  'Xem toàn bộ từ đầu': 'Start from the beginning',
  'Tiếp tục từ chỗ dừng': 'Continue where you left off',
  'Đang dừng ở: {screen}': 'Stopped at: {screen}',
  'Từ màn này đến hết': 'From this screen to the end',
  'Chỉ màn này': 'This screen only',
  'Hướng dẫn theo từng màn': 'Guides by screen',
  'Xem lại một màn riêng lẻ.': 'Replay a single screen.',
  'Chạy liền mạch qua {n} màn; màn tài khoản của bạn không dùng sẽ tự bỏ qua.': 'Runs through {n} screens in one go; screens your account cannot use are skipped.',
};

export default en;
