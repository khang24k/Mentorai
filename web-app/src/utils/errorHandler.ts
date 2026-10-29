import { toast } from 'react-hot-toast';

export const handleApiError = (error: any) => {
  if (error.response) {
    const status = error.response.status;
    const errorData = error.response.data?.error;

    switch (status) {
      case 401:
        toast.error('Phiên đăng nhập hết hạn');
        break;
      case 403:
        toast.error('Bạn không có quyền thực hiện thao tác này');
        break;
      case 404:
        toast.error('Không tìm thấy dữ liệu yêu cầu');
        break;
      case 400:
      case 422: {
        const details = errorData?.details;
        if (details && Array.isArray(details) && details.length > 0) {
          toast.error(details[0].message || 'Dữ liệu không hợp lệ');
        } else {
          toast.error(errorData?.message || 'Dữ liệu không hợp lệ');
        }
        break;
      }
      case 500:
        toast.error('Lỗi máy chủ, vui lòng thử lại sau');
        break;
      case 503:
        toast.error('Dịch vụ đang bảo trì, vui lòng thử lại sau');
        break;
      default:
        toast.error(errorData?.message || 'Đã có lỗi xảy ra');
        break;
    }
  } else if (error.request) {
    toast.error('Không thể kết nối máy chủ. Kiểm tra kết nối mạng.');
  } else {
    toast.error(error.message || 'Lỗi không xác định');
  }
};
