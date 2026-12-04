interface AlertBoxOptions {
  alertIcon: 'warning'
  title: string
  message: string
  btnTitle: string
  themeColor: string
  btnColor: string
  border: boolean
}

interface AlertBoxApi {
  render(options: AlertBoxOptions): void
}

declare global {
  interface Window {
    alertbox?: AlertBoxApi
  }
}

export {}
