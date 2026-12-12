import { LoaderCircle } from 'lucide-react'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'

export interface DeleteFormDialogProps {
  /** Title of the form to delete; null closes the dialog. */
  formTitle: string | null
  responseCount?: number
  loading?: boolean
  onConfirm: () => void
  onCancel: () => void
}

export function DeleteFormDialog({ formTitle, responseCount = 0, loading, onConfirm, onCancel }: DeleteFormDialogProps) {
  return (
    <Dialog open={formTitle !== null} onOpenChange={(open) => !open && !loading && onCancel()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Delete form?</DialogTitle>
          <DialogDescription>
            “{formTitle}” will be deleted permanently
            {responseCount > 0
              ? ` together with its ${responseCount} response${responseCount === 1 ? '' : 's'}`
              : ''}
            . Printed QR codes for this form will stop working. This cannot be undone.
          </DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <Button variant="outline" onClick={onCancel} disabled={loading}>
            Cancel
          </Button>
          <Button variant="destructive" onClick={onConfirm} disabled={loading}>
            {loading && <LoaderCircle className="animate-spin" aria-hidden="true" />}
            Delete form
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

export default DeleteFormDialog
