"use client";

// Ranh gioi loi cho TUNG cua so ung dung: mot ung dung hong khong keo sap ca Desktop.
// Thong bao than thien + "Thử lại" (dung lai ung dung) + "Đóng cửa sổ". Nam trong chunk WindowLayer (lazy).
import { Component } from "react";
import { X } from "lucide-react";
import { ErrorState } from "../_ui/States";
import Button from "../_ui/Button";

export default class AppErrorBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { error: null, attempt: 0 };
  }

  static getDerivedStateFromError(error) {
    return { error };
  }

  componentDidCatch(error, info) {
    console.error(`[app-error] ${this.props.appId}:`, error?.message || error, info?.componentStack?.split("\n").slice(0, 4).join("\n"));
  }

  retry = () => this.setState((s) => ({ error: null, attempt: s.attempt + 1 }));

  render() {
    const { error, attempt } = this.state;
    if (!error) return <div key={attempt} className="contents">{this.props.children}</div>;
    return (
      <div className="flex h-full flex-col items-center justify-center" data-testid={`app-error-${this.props.appId}`}>
        <ErrorState
          title={`${this.props.title || "Ứng dụng"} vừa vấp ngã`}
          description="Ứng dụng gặp lỗi bất ngờ. Các cửa sổ khác vẫn chạy bình thường. Thử mở lại nhé."
          onRetry={this.retry}
          retryLabel="Thử lại"
        />
        {this.props.onClose && (
          <Button variant="ghost" size="sm" icon={X} onClick={this.props.onClose} className="-mt-6">Đóng cửa sổ</Button>
        )}
      </div>
    );
  }
}
