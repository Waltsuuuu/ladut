import { useSwipeDismiss } from '../../app/useSwipeDismiss';
import { Icon } from '../../app/Icon';

export function RemovalNotice({
  name,
  onUndo,
  onDismiss,
}: {
  name: string;
  onUndo: () => void;
  onDismiss: () => void;
}) {
  const swipe = useSwipeDismiss(onDismiss);

  return (
    <div className="removal-notice-wrap">
      <div
        className="undo-notice removal-notice"
        role="status"
        data-dragging={swipe.dragging}
        data-leaving={swipe.leaving}
        style={swipe.style}
        {...swipe.handlers}
      >
        <span>{name} poistettu.</span>
        <div className="removal-notice-actions">
          <button
            type="button"
            className="button button-quiet"
            onClick={onUndo}
            disabled={swipe.leaving}
          >
            Kumoa
          </button>
          <button
            type="button"
            className="button button-quiet icon-button"
            aria-label="Sulje poistoilmoitus"
            onClick={onDismiss}
            disabled={swipe.leaving}
          >
            <Icon name="close" />
          </button>
        </div>
      </div>
    </div>
  );
}
