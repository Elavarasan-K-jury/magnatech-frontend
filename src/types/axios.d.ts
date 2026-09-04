declare module 'axios' {
  const axios: any
  export default axios
  export type AxiosError<T = any> = any
  export type AxiosResponse<T = any> = { data: T; status: number; statusText: string; headers: any; config: any }
  export type AxiosRequestConfig = any
  export type InternalAxiosRequestConfig = any
  export type AxiosInstance = any
  export type AxiosInterceptorManager = any
  export type AxiosStatic = any
  export const AxiosError: any
  export const AxiosHeaders: any
  export const Cancel: any
  export const CancelToken: any
  export const isAxiosError: any
  export const isCancel: any
  export const all: any
  export const spread: any
  export const toFormData: any
}