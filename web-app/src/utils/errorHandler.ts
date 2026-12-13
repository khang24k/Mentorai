import { toast } from 'react-hot-toast';

export interface ApiValidationDetail {
  field?: string;
  message?: string;
}

export interface ApiErrorPayload {
  code?: string;
  message?: string;
  details?: ApiValidationDetail[];
}

const FIELD_LABELS: Record<string, string> = {
  email: 'Email',
  password: 'Mật khẩu',
  fullName: 'Họ và tên',
  username: 'Tên đăng nhập',
  code: 'Mã OTP',
  resetToken: 'Phiên đặt lại mật khẩu',
  oldPassword: 'Mật khẩu hiện tại',
  newPassword: 'Mật khẩu mới',
  refreshToken: 'Phiên đăng nhập',
};

const toastedErrors = new WeakSet<object>();

const getFieldLabel = (field?: string): string => {
  if (!field) return 'Trường dữ liệu';
  return FIELD_LABELS[field] || field;
};

export const translateValidationDetail = (detail: ApiValidationDetail): string => {
  const field = detail.field || '';
  const label = getFieldLabel(field);
  const rawMessage = detail.message || '';

  if (field === 'newPassword' && /ref:oldPassword|contains an invalid value/i.test(rawMessage)) {
    return 'Mật khẩu mới không được trùng với mật khẩu hiện tại.';
  }

  if (field === 'code' && /fails to match/i.test(rawMessage)) {
    return 'Mã OTP phải gồm đúng 6 chữ số.';
  }

  if (field === 'username' && /fails to match/i.test(rawMessage)) {
    return 'Tên đăng nhập chỉ được chứa chữ cái, số và dấu gạch dưới.';
  }

  if (/is required|is not allowed to be empty/i.test(rawMessage)) {
    return `${label} không được để trống.`;
  }

  if (/must be a valid email/i.test(rawMessage)) {
    return 'Email không đúng định dạng.';
  }

  const minLenMatch = rawMessage.match(/length must be at least (\d+)/i);
  if (minLenMatch) {
    return `${label} phải có ít nhất ${minLenMatch[1]} ký tự.`;
  }

  const maxLenMatch = rawMessage.match(/length must be less than or equal to (\d+)/i);
  if (maxLenMatch) {
    return `${label} không được vượt quá ${maxLenMatch[1]} ký tự.`;
  }

  const exactLenMatch = rawMessage.match(/length must be (\d+) characters long/i);
  if (exactLenMatch) {
    return `${label} phải có đúng ${exactLenMatch[1]} ký tự.`;
  }

  const minNumMatch = rawMessage.match(/must be greater than or equal to (\d+(?:\.\d+)?)/i);
  if (minNumMatch) {
    return `${label} phải lớn hơn hoặc bằng ${minNumMatch[1]}.`;
  }

  const maxNumMatch = rawMessage.match(/must be less than or equal to (\d+(?:\.\d+)?)/i);
  if (maxNumMatch) {
    return `${label} phải nhỏ hơn hoặc bằng ${maxNumMatch[1]}.`;
  }

  if (/must be a number/i.test(rawMessage)) {
    return `${label} phải là một số hợp lệ.`;
  }

  if (/must contain at least 1 keys/i.test(rawMessage)) {
    return 'Vui lòng nhập ít nhất một thông tin cần cập nhật.';
  }

  return rawMessage || 'Dữ liệu không hợp lệ.';
};

export const getApiFieldErrors = (error: unknown): Record<string, string> => {
  const err = error as { response?: { data?: { error?: ApiErrorPayload } } } | null;
  const errorData = err?.response?.data?.error;
  if (!errorData) return {};

  const fieldErrors: Record<string, string> = {};

  if (errorData.code === 'ERR_USER_001') {
    fieldErrors.email = 'Email này đã được đăng ký.';
  } else if (errorData.code === 'ERR_USER_002') {
    fieldErrors.username = 'Tên đăng nhập này đã được sử dụng.';
  } else if (errorData.code === 'ERR_AUTH_003') {
    fieldErrors.oldPassword = 'Mật khẩu hiện tại không chính xác.';
  }

  if (Array.isArray(errorData.details)) {
    for (const detail of errorData.details) {
      if (detail?.field && !fieldErrors[detail.field]) {
        fieldErrors[detail.field] = translateValidationDetail(detail);
      }
    }
  }

  return fieldErrors;
};

export const getApiErrorMessage = (
  error: unknown,
  fallback = 'Đã có lỗi xảy ra. Vui lòng thử lại.'
): string => {
  const err = error as {
    response?: { status?: number; data?: { error?: ApiErrorPayload } };
    request?: unknown;
    message?: string;
  } | null;

  if (err?.response) {
    const status = err.response.status;
    const errorData = err.response.data?.error;
    const code = errorData?.code;
    const serverMessage = typeof errorData?.message === 'string' ? errorData.message : '';
    const details = Array.isArray(errorData?.details) ? errorData.details : [];

    switch (code) {
      case 'ERR_AUTH_001':
        if (/no longer active/i.test(serverMessage)) {
          return 'Tài khoản không còn hoạt động.';
        }
        return 'Email hoặc mật khẩu không chính xác.';
      case 'ERR_AUTH_002':
        return 'Phiên đăng nhập đã hết hạn hoặc không hợp lệ. Vui lòng đăng nhập lại.';
      case 'ERR_AUTH_003':
        return serverMessage || 'Mật khẩu hiện tại không chính xác.';
      case 'ERR_USER_001':
        return 'Email này đã được đăng ký.';
      case 'ERR_USER_002':
        return 'Tên đăng nhập này đã được sử dụng.';
      case 'ERR_USER_003':
        return 'Không tìm thấy thông tin người dùng.';
      case 'ERR_RESET_TOKEN_INVALID':
        return serverMessage || 'Mã đặt lại mật khẩu không hợp lệ hoặc đã hết hạn.';
      case 'ERR_EMAIL_NOT_CONFIGURED':
        return serverMessage || 'Chức năng gửi mã OTP chưa được cấu hình email. Vui lòng liên hệ quản trị viên.';
      case 'ERR_EMAIL_DELIVERY':
        return serverMessage || 'Hiện chưa gửi được email OTP. Vui lòng thử lại sau.';
      case 'ERR_TOO_MANY_REQUESTS':
      case 'ERR_SYS_429':
        return 'Bạn đã gửi quá nhiều yêu cầu. Vui lòng thử lại sau ít phút.';
      case 'ERR_FORBIDDEN_INTERNAL':
        return 'Không được phép truy cập tài nguyên nội bộ.';
      case 'ERR_AUTH_FORBIDDEN':
        return serverMessage || 'Bạn không có quyền thực hiện thao tác quản trị này.';
      case 'ERR_AI_TIMEOUT':
        return serverMessage || 'Yêu cầu tới AI quá thời gian chờ. Vui lòng thử lại sau.';
      case 'ERR_AI_ALL_KEYS_EXHAUSTED':
        return (
          serverMessage ||
          'Tất cả API key AI hiện đều đang bận hoặc không khả dụng. Vui lòng thử lại sau hoặc kiểm tra trong trang Quản trị.'
        );
      case 'ERR_AI_RATE_LIMITED':
        return serverMessage || 'API key AI đang vượt giới hạn tần suất (429). Vui lòng thử lại sau ít phút.';
      case 'ERR_AI_KEY_INVALID':
        return serverMessage || 'API key AI không hợp lệ hoặc đã bị thu hồi.';
      case 'ERR_AI_QUOTA_EXCEEDED':
        return serverMessage || 'API key AI đã hết hạn mức sử dụng (quota).';
      case 'ERR_AI_PROVIDER_OVERLOADED':
        return serverMessage || 'Hệ thống AI đang quá tải tạm thời. Vui lòng thử lại sau.';
      case 'ERR_AI_NETWORK_ERROR':
        return serverMessage || 'Không thể kết nối tới máy chủ AI.';
      case 'ERR_AI_MODEL_UNAVAILABLE':
        return serverMessage || 'Model AI hiện không khả dụng.';
      case 'ERR_AI_INVALID_OUTPUT':
        return serverMessage || 'AI trả về định dạng dữ liệu chưa hợp lệ. Vui lòng thử lại.';
      case 'ERR_AI_NOT_CONFIGURED':
        return serverMessage || 'Dịch vụ AI chưa được cấu hình API key.';
      case 'ERR_OPENROUTER_FAILED':
      case 'ERR_OPENROUTER_STREAM_FAILED':
      case 'ERR_AI_STREAM_FAILED':
        return serverMessage || 'Lỗi kết nối hoặc xử lý phản hồi từ AI.';
      case 'ERR_AI_MATERIAL_NO_TEXT':
        return serverMessage || 'Tài liệu này chưa có văn bản trích xuất để AI xử lý.';
      case 'ERR_ACAD_CURRICULUM_RESET_CONFIRMATION_REQUIRED':
        return (
          serverMessage ||
          'Bạn đã thiết lập học kỳ. Vui lòng xác nhận xóa toàn bộ dữ liệu trước đó và nhập mật khẩu để tiếp tục.'
        );
      case 'ERR_AUTH_VERIFICATION_UNAVAILABLE':
        return (
          serverMessage ||
          'Không thể kết nối dịch vụ xác thực để kiểm tra mật khẩu. Vui lòng thử lại sau.'
        );
      case 'ERR_INTERNAL_NOT_CONFIGURED':
        return serverMessage || 'Hệ thống chưa cấu hình xác thực nội bộ.';
      case 'ERR_SYS_503':
        return serverMessage && !/^Service Unavailable$/i.test(serverMessage)
          ? serverMessage
          : 'Dịch vụ tạm thời không khả dụng. Vui lòng thử lại sau.';
      case 'ERR_SYS_500':
        return 'Lỗi máy chủ hệ thống. Vui lòng thử lại sau.';
      case 'ERR_VALIDATION':
        if (details.length > 0) {
          return translateValidationDetail(details[0]);
        }
        return 'Dữ liệu không hợp lệ.';
      default:
        break;
    }

    const isGenericEnglishPlaceholder =
      !serverMessage || /^(Internal Server Error|Service Unavailable)$/i.test(serverMessage.trim());

    switch (status) {
      case 400:
      case 422:
        if (details.length > 0) {
          return translateValidationDetail(details[0]);
        }
        return serverMessage || 'Dữ liệu không hợp lệ.';
      case 401:
        return 'Phiên đăng nhập đã hết hạn hoặc không hợp lệ. Vui lòng đăng nhập lại.';
      case 403:
        return serverMessage || 'Bạn không có quyền thực hiện thao tác này.';
      case 404:
        return serverMessage || 'Không tìm thấy dữ liệu yêu cầu.';
      case 429:
        return !isGenericEnglishPlaceholder
          ? serverMessage
          : 'Bạn đã gửi quá nhiều yêu cầu. Vui lòng thử lại sau ít phút.';
      case 500:
        return !isGenericEnglishPlaceholder
          ? serverMessage
          : 'Lỗi máy chủ hệ thống. Vui lòng thử lại sau.';
      case 502:
      case 503:
        return !isGenericEnglishPlaceholder
          ? serverMessage
          : 'Dịch vụ tạm thời không khả dụng. Vui lòng thử lại sau.';
      case 504:
        return !isGenericEnglishPlaceholder
          ? serverMessage
          : 'Yêu cầu tới dịch vụ AI quá thời gian chờ. Vui lòng thử lại sau.';
      default:
        return serverMessage || fallback;
    }
  }

  if (err?.request) {
    return 'Không thể kết nối máy chủ. Kiểm tra kết nối mạng.';
  }

  if (err?.message) {
    return err.message;
  }

  return fallback;
};

export const handleApiError = (error: unknown, fallback?: string): string => {
  const message = getApiErrorMessage(error, fallback);

  if (error && typeof error === 'object') {
    if (toastedErrors.has(error)) {
      return message;
    }
    toastedErrors.add(error);
  }

  toast.error(message);
  return message;
};
