// ErrorViewData.js
export const FALLBACK_ERROR_MESSAGE = 'something went wrong.'
export default class ErrorViewData {
  static SUCCESS = 'success'
  static ERROR = 'error'
  static INFO = 'info'
  static WARN = 'warning'

  constructor({ message, severity = 'error', link = null, clipboard = null }) {
    this.message = message
    this.severity = severity
    this.link = link || null
    this.clipboard = clipboard || null
  }

  static ofNone() {
    return new ErrorViewData({ message: '', severity: ErrorViewData.INFO })
  }

  static ofSuccess(message, link, clipboard) {
    return new ErrorViewData({
      message,
      severity: ErrorViewData.SUCCESS,
      link,
      clipboard,
    })
  }

  static ofInfo(message, link, clipboard) {
    return new ErrorViewData({
      message,
      severity: ErrorViewData.INFO,
      link,
      clipboard,
    })
  }

  static ofError(message, link, clipboard) {
    return new ErrorViewData({
      message,
      severity: ErrorViewData.ERROR,
      link,
      clipboard,
    })
  }

  static ofWarn(message, link, clipboard) {
    return new ErrorViewData({
      message,
      severity: ErrorViewData.WARN,
      link,
      clipboard,
    })
  }

  static fromCaught(error) {
    return new ErrorViewData({
      message: error.message,
      severity: ErrorViewData.SUCCESS,
    })
  }
}

/**
 * The message to show for a failed request: the Forge API's own error
 * message when the response carries one, else a generic fallback.
 *
 * @param {Response|Error} response  a rejected fetch or a non-ok response
 * @return {Promise<String>}
 */
export const responseErrorMessage = async (response) => {
  if (response instanceof Error) {
    return response.message
  }
  if (!(response?.json instanceof Function)) {
    return FALLBACK_ERROR_MESSAGE
  }
  try {
    const json = await response.json()
    // `||` rather than `??` so an empty errors list or blank message falls
    // through to the next source instead of showing nothing
    return (
      json?._embedded?.errors?.[0]?.message ||
      json?.message ||
      FALLBACK_ERROR_MESSAGE
    )
  } catch (err) {
    return FALLBACK_ERROR_MESSAGE
  }
}

export const errorHandlersFactory = (setError) => {
  const onResponseError = async (response) => {
    if (response instanceof Error) {
      return setError(new ErrorViewData(response))
    }
    setError(ErrorViewData.ofError(await responseErrorMessage(response)))
  }

  return {
    onClear: () => setError(ErrorViewData.ofNone()),
    onError: (message) => setError(ErrorViewData.ofError(message)),
    onInfo: (message) => setError(ErrorViewData.ofInfo(message)),
    onSuccess: (message) => setError(ErrorViewData.ofSuccess(message)),
    onWarn: (message) => setError(ErrorViewData.ofWarn(message)),
    onResponseError,
  }
}
