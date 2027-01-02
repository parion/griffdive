export function useCopySteamLink() {
  const { push: pushToast } = useToasts()
  return (link: string): void => {
    if (!navigator.clipboard?.writeText) {
      pushToast('Could not copy the link', 'warn')
      return
    }
    navigator.clipboard.writeText(link)
      .then(() => pushToast('Steam lobby link copied'))
      .catch(() => pushToast('Could not copy the link', 'warn'))
  }
}
