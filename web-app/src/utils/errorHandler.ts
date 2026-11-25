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
      case 'ERR_SYS_503':
        return 'Dịch vụ tạm thời không khả dụng. Vui lòng thử lại sau.';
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
        return 'Bạn không có quyền thực hiện thao tác này.';
      case 404:
        return 'Không tìm thấy dữ liệu yêu cầu.';
      case 429:
        return 'Bạn đã gửi quá nhiều yêu cầu. Vui lòng thử lại sau ít phút.';
      case 500:
        return 'Lỗi máy chủ hệ thống. Vui lòng thử lại sau.';
      case 503:
        return 'Dịch vụ tạm thời không khả dụng. Vui lòng thử lại sau.';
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
