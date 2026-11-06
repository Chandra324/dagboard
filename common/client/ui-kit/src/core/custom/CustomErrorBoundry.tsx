import type React from 'react';
import { Component } from 'react';

interface AppErrorBoundryProps {
  alternative: (error?: Error) => React.ReactNode;
  children: React.ReactNode;
}

interface AppErrorBoundryState {
  hasError: boolean;
  error?: Error;
}

class AppErrorBoundry extends Component<
  AppErrorBoundryProps,
  AppErrorBoundryState
> {
  constructor(props: AppErrorBoundryProps) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError(error: Error) {
    return {
      hasError: true,
      error,
    };
  }

  componentDidUpdate(prevProps: Readonly<AppErrorBoundryProps>): void {
    if (prevProps.children !== this.props.children) {
      this.setState({ hasError: false });
    }
  }

  render() {
    const { alternative, children } = this.props;
    const { hasError, error } = this.state;

    if (hasError) {
      return alternative(error);
    }

    return children;
  }
}

export default AppErrorBoundry;
