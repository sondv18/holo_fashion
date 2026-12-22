// SPDX-License-Identifier: GPL-3.0-or-later
// Nội dung các tour của HOLO Fashion. Chỉ là dữ liệu: câu tiếng Việt gốc (dịch ở ../i18n.ts) + tên data-tour.
// Thêm tour mới: viết một TourDef, thêm vào TOURS, gắn data-tour="..." vào JSX của màn tương ứng,
// thêm bản dịch tiếng Anh vào ../i18n.en.ts. Kiểm thử onboarding.test.ts tự kiểm tra selector có trong mã nguồn.
import type { ChecklistItemDef, JourneyDef, TourDef } from '../types.ts';

const welcome: TourDef = {
  id: 'welcome',
  title: 'Chào mừng đến HOLO Fashion',
  screen: 'Hôm nay',
  summary: 'Làm quen menu, màn Hôm nay và danh sách việc cần làm.',
  routes: ['/'],
  steps: [
    {
      title: 'Chào mừng đến HOLO Fashion',
      body: 'Hướng dẫn sẽ đi lần lượt qua các màn chính, theo đúng thứ tự làm hàng: mẫu → vật tư → may → nhập kho → bán → giao. Bấm "Tiếp" để xem, "Bỏ qua" để dừng; mở lại và tiếp tục bất cứ lúc nào ở mục Hướng dẫn.',
    },
    {
      target: ['nav-main', 'nav-mobile-menu'],
      title: 'Menu chính',
      body: 'Các màn được chia theo nhóm: Bán hàng, Sản phẩm, Kho, Quản trị. Bạn chỉ thấy các màn mà tài khoản được phép dùng.',
      side: 'right',
    },
    {
      target: 'today-stats',
      route: '/',
      optional: true,
      title: 'Màn Hôm nay',
      body: 'Đơn mới, doanh thu, lãi gộp và COD chưa về trong ngày. Mở app là thấy ngay việc cần làm.',
      side: 'bottom',
    },
    {
      target: 'onb-checklist',
      optional: true,
      title: 'Việc cần làm để bắt đầu',
      body: 'Danh sách 6 việc tự đánh dấu khi bạn làm xong (tính từ dữ liệu của thương hiệu). Bấm một việc để được hướng dẫn từng bước.',
      side: 'bottom',
    },
    {
      target: 'today-pack',
      optional: true,
      title: 'Đơn cần đóng gói',
      body: 'Đơn đã chốt chờ gửi đi. Bấm "In phiếu" để in phiếu đóng gói cho cả loạt.',
      side: 'top',
    },
    {
      target: 'onb-help',
      title: 'Cần trợ giúp?',
      body: 'Nút ❓ ở góc màn hình mở hướng dẫn từ màn đang xem đến hết, hoặc chỉ màn đó. Trang Hướng dẫn trong menu cho xem lại toàn bộ hoặc tiếp tục từ chỗ dừng.',
      side: 'left',
    },
  ],
};

const storeInfo: TourDef = {
  id: 'store-info',
  title: 'Thông tin thương hiệu',
  screen: 'Cài đặt',
  summary: 'Tên, số điện thoại, địa chỉ in trên phiếu đóng gói và hóa đơn.',
  routes: ['/settings'],
  perms: ['settings.manage'],
  steps: [
    {
      target: 'settings-store',
      route: '/settings',
      title: 'Thông tin thương hiệu',
      body: 'Điền số điện thoại, địa chỉ gửi hàng, mã số thuế và lời chào cuối phiếu. Các thông tin này được in trên phiếu đóng gói và hóa đơn.',
      side: 'bottom',
    },
    {
      target: 'settings-save',
      title: 'Lưu cài đặt',
      body: 'Bấm "Lưu cài đặt" sau khi sửa. Việc này trong danh sách tự đánh dấu xong khi đã có số điện thoại hoặc địa chỉ.',
      side: 'bottom',
    },
  ],
};

const styles: TourDef = {
  id: 'styles',
  title: 'Mẫu thiết kế',
  screen: 'Mẫu',
  summary: 'Tạo mẫu, khai báo màu – size, tech pack, thông số, định mức và giá vốn.',
  routes: ['/styles'],
  perms: ['fashion.write'],
  steps: [
    {
      target: 'styles-add',
      route: '/styles',
      title: 'Tạo mẫu mới',
      body: 'Mỗi mẫu có mã, tên, bộ sưu tập, giá bán dự kiến, danh sách màu và size. Phần mềm tự sinh mã kho cho từng màu – size.',
      side: 'bottom',
    },
    {
      target: 'styles-filter',
      title: 'Tìm và lọc mẫu',
      body: 'Gõ mã, tên hoặc bộ sưu tập; lọc theo trạng thái (đang phát triển, sẵn sàng sản xuất, đang bán...).',
      side: 'bottom',
    },
    {
      target: 'styles-list',
      title: 'Mở một mẫu',
      body: 'Bấm vào một mẫu để xem chi tiết. Hướng dẫn sẽ tự đi tiếp khi mẫu mở ra.',
      side: 'top',
      advanceWhen: { appear: 'style-tabs' },
    },
    {
      target: 'style-tabs',
      optional: true,
      title: 'Chi tiết mẫu',
      body: 'Mã kho theo màu – size, tiến độ 6 bước, file tech pack theo phiên bản, bảng thông số (POM) có dung sai, và định mức vải, phụ liệu, công may để ra giá vốn dự tính.',
      side: 'bottom',
    },
    {
      target: 'style-new-batch',
      optional: true,
      title: 'Đặt may từ mẫu',
      body: 'Mẫu đã chốt thì tạo lô gia công ngay tại đây: nhập số lượng theo từng màu – size.',
      side: 'bottom',
    },
  ],
};

const materials: TourDef = {
  id: 'materials',
  title: 'Vật tư & phụ liệu',
  screen: 'Vật tư',
  summary: 'Danh mục vải, phụ liệu; nhập vật tư vào kho để lô may tự trừ.',
  routes: ['/materials'],
  perms: ['fashion.write'],
  steps: [
    {
      target: 'materials-add',
      route: '/materials',
      title: 'Thêm vật tư',
      body: 'Vải, nhãn, chỉ, túi, tem... mỗi loại một dòng với đơn vị tính (mét, cái, cuộn) và số lượng đặt tối thiểu.',
      side: 'bottom',
    },
    {
      target: 'materials-receive',
      optional: true,
      title: 'Nhập vật tư',
      body: 'Mua vải, phụ liệu về thì tạo phiếu nhập kho. Giá vốn vật tư dùng để tính giá thành từng lô may.',
      side: 'bottom',
    },
    {
      target: 'materials-list',
      title: 'Tồn vật tư',
      body: 'Số lượng còn trong kho. Khi nhận hàng một lô gia công, vật tư theo định mức được trừ tự động.',
      side: 'top',
    },
  ],
};

const batches: TourDef = {
  id: 'batches',
  title: 'Lô gia công',
  screen: 'Lô gia công',
  summary: 'Đặt xưởng may, theo dõi công đoạn, nhận hàng và QC, ra giá vốn thực.',
  routes: ['/batches'],
  perms: ['production.manage'],
  steps: [
    {
      target: 'batches-add',
      route: '/batches',
      title: 'Tạo lô gia công',
      body: 'Chọn mẫu, xưởng, ngày hẹn và số lượng theo từng màu – size. Vật tư cần cho lô được tính từ định mức.',
      side: 'bottom',
    },
    {
      target: 'batches-list',
      title: 'Mở một lô',
      body: 'Bấm vào một lô để xem công đoạn và nhận hàng. Hướng dẫn sẽ tự đi tiếp khi lô mở ra.',
      side: 'top',
      advanceWhen: { appear: 'batch-stages' },
    },
    {
      target: 'batch-stages',
      optional: true,
      title: 'Công đoạn',
      body: 'Cắt may, in, hoàn thiện, đóng gói: đánh dấu từng công đoạn khi xưởng làm xong để biết lô đang ở đâu.',
      side: 'right',
    },
    {
      target: 'batch-receive',
      optional: true,
      title: 'Nhận hàng & QC',
      body: 'Đếm số đạt và lỗi, đo kiểm theo thông số. Hàng đạt tự vào kho theo màu – size, vật tư tự trừ, ra giá vốn thực từng cái.',
      side: 'bottom',
    },
  ],
};

const inventory: TourDef = {
  id: 'inventory',
  title: 'Nhập kho và tồn kho',
  screen: 'Nhập kho & tồn',
  summary: 'Phiếu nhập vật tư, hàng mua sẵn; xem tồn theo màu – size và mã sắp hết.',
  routes: ['/receipts', '/inventory'],
  perms: ['inventory.receive'],
  steps: [
    {
      target: 'receipts-new',
      route: '/receipts',
      title: 'Tạo phiếu nhập',
      body: 'Nhập vải, phụ liệu hoặc hàng mua sẵn từ nhà cung cấp: chọn mã, số lượng, giá nhập rồi "Xác nhận nhập kho". Hàng may xong vào kho qua bước nhận lô gia công.',
      side: 'bottom',
    },
    {
      target: 'receipts-list',
      title: 'Danh sách phiếu nhập',
      body: 'Phiếu nháp có thể sửa tiếp; phiếu đã nhập kho không sửa được, chỉ hủy (tồn kho được trả lại).',
      side: 'top',
    },
    {
      target: 'inventory-stats',
      route: '/inventory',
      title: 'Tồn kho',
      body: 'Số mã hàng, giá trị tồn theo giá vốn và số mã đã hết hoặc âm.',
      side: 'bottom',
    },
    {
      target: 'inventory-filter',
      title: 'Mã sắp hết',
      body: 'Đánh dấu "Chỉ hàng hết / âm" để biết size nào cần may thêm. Bấm vào một dòng để xem thẻ kho (lịch sử nhập, xuất).',
      side: 'bottom',
    },
  ],
};

const drops: TourDef = {
  id: 'drops',
  title: 'Drop & định giá',
  screen: 'Drop',
  summary: 'Gom mẫu vào một đợt mở bán, định giá, tính lãi và điểm hòa vốn trước khi bán.',
  routes: ['/drops'],
  perms: ['drops.manage'],
  steps: [
    {
      target: 'drops-add',
      route: '/drops',
      title: 'Tạo drop',
      body: 'Mỗi đợt mở bán là một drop: mã, tên, ngày mở bán và số suất pre-order.',
      side: 'bottom',
    },
    {
      target: 'drops-list',
      title: 'Mở một drop',
      body: 'Bấm vào một drop để định giá. Hướng dẫn sẽ tự đi tiếp khi drop mở ra.',
      side: 'top',
      advanceWhen: { appear: 'drop-pricing' },
    },
    {
      target: 'drop-pricing',
      optional: true,
      title: 'Định giá từng mẫu',
      body: 'Nhập giá bán và số lượng dự kiến: phần mềm tính markup, biên lãi, lãi ròng khi bán thẳng, pre-order, qua sàn và điểm hòa vốn.',
      side: 'top',
    },
    {
      target: 'drop-forecast',
      optional: true,
      title: 'Dự báo và thực tế',
      body: 'Tổng vốn, chi phí chụp ảnh, quảng cáo, quà KOL và lãi ròng dự kiến; bên cạnh là số đã bán thực tế để so sánh.',
      side: 'top',
    },
  ],
};

const orders: TourDef = {
  id: 'orders',
  title: 'Đơn online & giao hàng',
  screen: 'Đơn online',
  summary: 'Nhận đơn từ Instagram, Facebook, TikTok, Shopee...; chốt đơn, in phiếu, giao đi, theo dõi COD.',
  routes: ['/orders'],
  perms: ['orders.manage'],
  steps: [
    {
      target: 'orders-new',
      route: '/orders',
      title: 'Tạo đơn',
      body: 'Ghi đơn từ mọi kênh: chọn kênh bán, khách, mã hàng, loại đơn (thường, pre-order, tặng KOL, đổi size) và cách trả (COD, cọc, đã trả).',
      side: 'bottom',
    },
    {
      target: 'orders-filter',
      title: 'Tìm và lọc đơn',
      body: 'Tìm theo số đơn, tên, số điện thoại, mã vận đơn; lọc theo trạng thái, kênh, thanh toán, drop và ngày.',
      side: 'bottom',
    },
    {
      target: 'orders-list',
      title: 'Mở một đơn',
      body: 'Tích chọn nhiều đơn để in phiếu đóng gói hàng loạt. Bấm vào một đơn để xem và xử lý; hướng dẫn sẽ tự đi tiếp khi đơn mở ra.',
      side: 'top',
      advanceWhen: { appear: 'order-actions' },
    },
    {
      target: 'order-actions',
      optional: true,
      title: 'Chốt đơn và giao hàng',
      body: '"Chốt đơn" trừ kho; "Giao đi" nhập hãng vận chuyển, mã vận đơn; khách nhận hàng thì bấm "Thành công". In phiếu đóng gói ngay tại đây.',
      side: 'top',
    },
  ],
};

const sales: TourDef = {
  id: 'sales',
  title: 'Bán tại quầy',
  screen: 'Bán tại quầy',
  summary: 'Bán ở cửa hàng, pop-up: quét mã, chọn khách, thanh toán và in hóa đơn.',
  routes: ['/pos'],
  perms: ['sales.create'],
  steps: [
    {
      target: 'pos-open-shift',
      route: '/pos',
      optional: true,
      title: 'Mở ca trước khi bán',
      body: 'Nhập tiền mặt đang có trong két rồi bấm "Mở ca". Hướng dẫn sẽ tự đi tiếp khi ca đã mở.',
      advanceWhen: { appear: 'pos-search' },
    },
    {
      target: 'pos-search',
      route: '/pos',
      title: 'Tìm hàng (F3)',
      body: 'Quét mã vạch trên tem hoặc gõ mã, tên mẫu, màu, size (không cần dấu) rồi Enter để thêm vào đơn. Phím F3 đưa con trỏ về ô này.',
      side: 'bottom',
    },
    {
      target: 'pos-drafts',
      title: 'Nhiều đơn cùng lúc (F2)',
      body: 'Mỗi tab là một đơn đang bán dở. F2 tạo đơn mới, Ctrl+Tab chuyển đơn: khách đang thử đồ vẫn phục vụ được khách khác.',
      side: 'bottom',
    },
    {
      target: 'pos-cart',
      title: 'Giỏ hàng',
      body: 'Sửa số lượng (+/-), bấm vào đơn giá để giảm giá hoặc sửa giá dòng. Mũi tên ↑↓ chọn dòng, Delete xóa dòng.',
      side: 'top',
    },
    {
      target: 'pos-customer',
      title: 'Chọn khách (F4)',
      body: 'Gắn khách để tích lũy, bán giá sỉ hoặc ghi nợ. Không chọn = khách lẻ.',
      side: 'left',
    },
    {
      target: 'pos-totals',
      title: 'Tổng tiền và giảm giá đơn (F8)',
      body: 'Kiểm tra số tiền khách cần trả. F8 giảm giá cả đơn; vượt hạn mức sẽ cần quản lý nhập PIN.',
      side: 'left',
    },
    {
      target: 'pos-pay',
      title: 'Thanh toán (F9)',
      body: 'Tiền mặt (tự tính tiền thừa), chuyển khoản VietQR, thẻ, kết hợp hoặc ghi nợ. Thanh toán xong hóa đơn được in.',
      side: 'top',
    },
    {
      target: 'pos-reprint',
      title: 'In lại đơn trước (F10)',
      body: 'Khách cần thêm một bản hóa đơn? Bấm đây hoặc F10.',
      side: 'top',
    },
    {
      target: 'pos-shortcuts',
      device: 'desktop',
      title: 'Phím tắt',
      body: 'Các phím tắt luôn hiện ở đây. Thuộc vài phím là bán nhanh hơn nhiều.',
      side: 'top',
    },
  ],
};

const reports: TourDef = {
  id: 'reports',
  title: 'Báo cáo',
  screen: 'Báo cáo',
  summary: 'Doanh thu, lãi gộp, công nợ, đơn hủy; xuất Excel.',
  routes: ['/reports'],
  perms: ['reports.view'],
  steps: [
    {
      target: 'reports-tabs',
      route: '/reports',
      title: 'Các loại báo cáo',
      body: 'Doanh thu và lãi gộp, công nợ khách hàng, đơn hủy. Lãi theo từng drop xem ở màn Drop & định giá.',
      side: 'bottom',
    },
    {
      target: 'reports-filter',
      optional: true,
      title: 'Khoảng ngày và cách nhóm',
      body: 'Chọn hôm nay, tuần, tháng hoặc khoảng tùy ý; nhóm theo ngày, sản phẩm, danh mục, thu ngân hoặc hình thức thanh toán.',
      side: 'bottom',
    },
    {
      target: 'reports-stats',
      optional: true,
      title: 'Số liệu tổng',
      body: 'Doanh thu thuần, lãi gộp, bán ghi nợ và đơn hủy trong khoảng đã chọn.',
      side: 'bottom',
    },
    {
      target: 'reports-export',
      title: 'Xuất Excel / CSV',
      body: 'Tải báo cáo về máy để gửi kế toán hoặc lưu trữ.',
      side: 'left',
    },
  ],
};

const printing: TourDef = {
  id: 'printing',
  title: 'In hóa đơn quầy',
  summary: 'Khổ giấy, in im lặng, in lại hóa đơn đã bán tại quầy.',
  routes: ['/sales'],
  perms: ['settings.manage'],
  steps: [
    {
      target: 'settings-print',
      route: '/settings',
      title: 'Cài đặt in',
      body: 'Chọn khổ giấy 80 mm hoặc 58 mm. Bật "In im lặng" để in thẳng ra máy in mặc định, không hiện hộp thoại.',
      side: 'top',
    },
    {
      target: 'sales-list',
      route: '/sales',
      title: 'In lại hóa đơn đã bán',
      body: 'Bấm vào một đơn để xem chi tiết và in lại. Ở màn bán tại quầy, F10 in lại đơn vừa bán.',
      side: 'top',
    },
  ],
};

// Chưa có tour "Có gì mới": 0.1.0 là bản đầu tiên. Bản sau thêm một TourDef có whatsNewVersion (xem pos_local).
const products: TourDef = {
  id: 'products',
  title: 'Mã hàng và giá',
  screen: 'Mã hàng & giá',
  summary: 'Mã kho từng màu – size sinh từ mẫu, giá bán, mã vạch; thêm hàng ngoài mẫu, nhập từ Excel.',
  routes: ['/products'],
  perms: ['products.write'],
  steps: [
    {
      target: 'products-tabs',
      route: '/products',
      title: 'Mã hàng, danh mục, đơn vị',
      body: 'Mỗi màu – size của một mẫu là một mã hàng, tự sinh khi khai báo mẫu. Ở đây sửa giá bán, mã vạch, danh mục và đơn vị tính.',
      side: 'bottom',
    },
    {
      target: 'products-filter',
      title: 'Tìm và lọc',
      body: 'Gõ tên (không dấu), mã hàng hoặc quét mã vạch; lọc theo danh mục, đang bán hoặc ngừng bán. Mã thuộc mẫu không xóa riêng được, chỉ chuyển sang ngừng bán.',
      side: 'bottom',
    },
    {
      target: 'products-import',
      title: 'Nhập nhiều mã hàng từ Excel',
      body: 'Tải file mẫu, điền danh sách hàng, xem trước rồi nhập một lần. Hợp với hàng nhập sẵn bán kèm như túi, phụ kiện.',
      side: 'bottom',
    },
    {
      target: 'products-add',
      title: 'Thêm hàng ngoài mẫu',
      body: 'Hàng không qua thiết kế, gia công (phụ kiện, túi, quà tặng) thì thêm thẳng ở đây. Hướng dẫn sẽ tự đi tiếp khi form hiện ra.',
      side: 'bottom',
      advanceWhen: { appear: 'product-form' },
    },
    {
      target: 'product-form',
      optional: true,
      title: 'Thông tin mã hàng',
      body: 'Nhập tên, đơn vị cơ bản và giá bán lẻ; có thể thêm đơn vị quy đổi, mỗi đơn vị một mã vạch, giá sỉ. Bấm Lưu khi xong.',
      side: 'top',
    },
  ],
};

const customers: TourDef = {
  id: 'customers',
  title: 'Khách hàng và công nợ',
  screen: 'Khách hàng',
  summary: 'Tìm khách, xem sổ công nợ và lịch sử mua, thu nợ, thêm khách mới.',
  routes: ['/customers'],
  perms: ['customers.read'],
  steps: [
    {
      target: 'customers-filter',
      route: '/customers',
      title: 'Tìm khách',
      body: 'Gõ tên, số điện thoại hoặc mã khách (không cần dấu). Đánh dấu "Chỉ khách đang nợ" để xem ai còn nợ.',
      side: 'bottom',
    },
    {
      target: 'customers-add',
      optional: true,
      title: 'Thêm khách',
      body: 'Tên, số điện thoại, địa chỉ, nhóm giá (khách lẻ hoặc đại lý, shop sỉ); quản lý đặt được hạn mức nợ và nợ đầu kỳ.',
      side: 'bottom',
    },
    {
      target: 'customers-list',
      title: 'Danh sách khách',
      body: 'Mỗi dòng có nhóm giá, hạn mức nợ và số đang nợ. Bấm một khách để xem chi tiết; hướng dẫn tự đi tiếp khi chi tiết mở ra.',
      side: 'top',
      advanceWhen: { appear: 'customer-detail' },
    },
    {
      target: 'customer-detail',
      optional: true,
      title: 'Sổ công nợ và thu nợ',
      body: 'Số đang nợ, hạn mức, sổ công nợ từng lần phát sinh và lịch sử mua hàng. Khách trả nợ thì bấm "Thu nợ" và in phiếu thu.',
      side: 'bottom',
    },
  ],
};

export const TOURS: TourDef[] = [welcome, storeInfo, styles, products, materials, batches, inventory, drops, orders, sales, customers, reports, printing];

/**
 * Hành trình đầy đủ theo thứ tự nghiệp vụ thương hiệu tự sản xuất, bán online:
 * cài đặt → mẫu (màu – size) → vật tư → lô gia công → nhập kho → drop & định giá → đơn online, giao hàng → bán tại quầy → báo cáo.
 * Màn người dùng không có quyền thì tự bỏ qua (nhân viên: Hôm nay → Đơn online → Bán tại quầy).
 */
export const FULL_JOURNEY: JourneyDef = {
  id: 'journey-full',
  title: 'Hướng dẫn đầy đủ',
  summary: 'Đi lần lượt qua các màn chính, từ cài đặt, mẫu, may hàng tới bán online, giao hàng và xem báo cáo.',
  tourIds: ['welcome', 'store-info', 'styles', 'products', 'materials', 'batches', 'inventory', 'drops', 'orders', 'sales', 'customers', 'reports'],
  autoStartRoles: ['admin'],
};
export const JOURNEYS: JourneyDef[] = [FULL_JOURNEY];

/** Checklist người mới (chỉ hiện cho chủ thương hiệu, xem CHECKLIST_PERM). */
export const CHECKLIST: ChecklistItemDef[] = [
  { id: 'store-info', title: 'Điền thông tin thương hiệu', tourId: 'store-info', fact: 'storeInfo' },
  { id: 'first-style', title: 'Tạo mẫu đầu tiên', tourId: 'styles', fact: 'hasStyle' },
  { id: 'first-batch', title: 'Nhận hàng lô gia công đầu tiên', tourId: 'batches', fact: 'hasReceivedBatch' },
  { id: 'first-drop', title: 'Lập drop và định giá', tourId: 'drops', fact: 'hasDrop' },
  { id: 'first-order', title: 'Ghi đơn online đầu tiên', tourId: 'orders', fact: 'hasOrder' },
  { id: 'packing', title: 'In phiếu đóng gói', tourId: 'orders', events: ['print:packing'] },
];

/** Quyền cần có để thấy checklist người mới (chủ thương hiệu). */
export const CHECKLIST_PERM = 'settings.manage';
