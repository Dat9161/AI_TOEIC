import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'Điều khoản sử dụng | Terms of Service — TOEIC Practice',
};

export default function TermsPage() {
  return (
    <div className="mx-auto max-w-3xl px-4 py-12 prose dark:prose-invert">
      <h1>Điều khoản sử dụng / Terms of Service</h1>
      <p className="text-muted-foreground text-sm">Cập nhật lần cuối: 2025-01-01 / Last updated: 2025-01-01</p>

      <h2>1. Chấp nhận điều khoản / Acceptance of Terms</h2>
      <p>
        Bằng cách sử dụng nền tảng TOEIC Practice, bạn đồng ý với các điều khoản sử dụng này.
        Nếu bạn không đồng ý, vui lòng không sử dụng dịch vụ.
      </p>
      <p>
        By using the TOEIC Practice platform, you agree to these terms of service.
        If you do not agree, please do not use the service.
      </p>

      <h2>2. Tài khoản người dùng / User Accounts</h2>
      <p>
        Bạn chịu trách nhiệm bảo mật thông tin đăng nhập của mình. Không được chia sẻ tài khoản
        với người khác. Chúng tôi có quyền đình chỉ tài khoản vi phạm điều khoản.
      </p>
      <p>
        You are responsible for maintaining the security of your login credentials.
        Do not share your account with others. We reserve the right to suspend accounts
        that violate these terms.
      </p>

      <h2>3. Sử dụng hợp lệ / Acceptable Use</h2>
      <p>
        Bạn đồng ý không sử dụng dịch vụ để: vi phạm pháp luật, gian lận, phá hoại hệ thống,
        hoặc xâm phạm quyền sở hữu trí tuệ của chúng tôi.
      </p>
      <p>
        You agree not to use the service to: violate laws, commit fraud, disrupt systems,
        or infringe our intellectual property rights.
      </p>

      <h2>4. Nội dung / Content</h2>
      <p>
        Tất cả nội dung câu hỏi, giải thích, và tài liệu học tập trên nền tảng thuộc sở hữu
        của chúng tôi hoặc được cấp phép hợp lệ. Không được sao chép hoặc phân phối lại.
      </p>
      <p>
        All question content, explanations, and learning materials on the platform are owned
        by us or properly licensed. Copying or redistribution is not permitted.
      </p>

      <h2>5. Giới hạn trách nhiệm / Limitation of Liability</h2>
      <p>
        Dịch vụ được cung cấp "nguyên trạng". Chúng tôi không đảm bảo kết quả thi TOEIC cụ thể.
        Điểm số ước tính chỉ mang tính tham khảo.
      </p>
      <p>
        The service is provided "as is". We do not guarantee specific TOEIC exam results.
        Estimated scores are for reference only.
      </p>

      <h2>6. Thay đổi điều khoản / Changes to Terms</h2>
      <p>
        Chúng tôi có thể cập nhật điều khoản này. Thay đổi quan trọng sẽ được thông báo qua email.
        Tiếp tục sử dụng dịch vụ sau khi thay đổi có nghĩa là bạn chấp nhận điều khoản mới.
      </p>
      <p>
        We may update these terms. Material changes will be notified via email.
        Continued use of the service after changes means you accept the new terms.
      </p>

      <h2>7. Liên hệ / Contact</h2>
      <p>
        Câu hỏi về điều khoản: legal@toeic.dev / Questions about terms: legal@toeic.dev
      </p>
    </div>
  );
}
