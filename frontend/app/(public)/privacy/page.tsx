import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'Chính sách bảo mật | Privacy Policy — TOEIC Practice',
};

export default function PrivacyPage() {
  return (
    <div className="mx-auto max-w-3xl px-4 py-12 prose dark:prose-invert">
      <h1>Chính sách bảo mật / Privacy Policy</h1>
      <p className="text-muted-foreground text-sm">Cập nhật lần cuối: 2025-01-01 / Last updated: 2025-01-01</p>

      <h2>1. Thu thập dữ liệu / Data Collection</h2>
      <p>
        Chúng tôi thu thập thông tin bạn cung cấp khi đăng ký tài khoản (email, tên hiển thị),
        dữ liệu học tập (kết quả luyện tập, từ vựng đã lưu), và thông tin kỹ thuật (địa chỉ IP,
        loại trình duyệt) để cải thiện dịch vụ.
      </p>
      <p>
        We collect information you provide when registering (email, display name), learning data
        (practice results, saved vocabulary), and technical information (IP address, browser type)
        to improve our service.
      </p>

      <h2>2. Sử dụng dữ liệu / Data Use</h2>
      <p>
        Dữ liệu của bạn được sử dụng để cung cấp dịch vụ luyện thi TOEIC, cá nhân hóa trải nghiệm
        học tập, và cải thiện nền tảng. Chúng tôi không bán dữ liệu cá nhân cho bên thứ ba.
      </p>
      <p>
        Your data is used to provide TOEIC practice services, personalize your learning experience,
        and improve the platform. We do not sell personal data to third parties.
      </p>

      <h2>3. Bảo mật dữ liệu / Data Security</h2>
      <p>
        Mật khẩu được mã hóa bằng bcrypt. Tất cả kết nối sử dụng HTTPS/TLS 1.2+.
        Chúng tôi áp dụng các biện pháp bảo mật tiêu chuẩn ngành để bảo vệ dữ liệu của bạn.
      </p>
      <p>
        Passwords are hashed with bcrypt. All connections use HTTPS/TLS 1.2+.
        We apply industry-standard security measures to protect your data.
      </p>

      <h2>4. Quyền của bạn / Your Rights</h2>
      <p>
        Bạn có quyền truy cập, xuất, và xóa dữ liệu cá nhân của mình bất kỳ lúc nào
        thông qua trang cài đặt tài khoản. Yêu cầu xóa tài khoản sẽ được xử lý trong vòng 30 ngày.
      </p>
      <p>
        You have the right to access, export, and delete your personal data at any time
        through your account settings. Account deletion requests will be processed within 30 days.
      </p>

      <h2>5. Liên hệ / Contact</h2>
      <p>
        Nếu bạn có câu hỏi về chính sách bảo mật, vui lòng liên hệ: privacy@toeic.dev
      </p>
      <p>
        If you have questions about this privacy policy, please contact: privacy@toeic.dev
      </p>
    </div>
  );
}
