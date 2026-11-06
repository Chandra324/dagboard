// Text Input, rebuilt as an outside widget package, with the SDK and no UI library: a
// labelled text field whose value is the widget's output. As the built-in one, it keeps what the user
// types and sends it once they stop typing for COMMON_DEBOUNCE's 600 ms, and takes a new value from
// its host when the dagboard gives one.
import { connect, scalarOf, wire } from '@microquant/widget-sdk';

/** How long after the last keystroke the value is sent, as ui-kit's COMMON_DEBOUNCE. */
const DEBOUNCE_MS = 600;

const root = document.createElement('div');
root.className = 'text-input';
const label = document.createElement('label');
label.htmlFor = 'value';
const name = document.createElement('span');
const required = document.createElement('span');
required.className = 'required';
required.textContent = ' *';
label.append(name, required);
const field = document.createElement('input');
field.id = 'value';
field.type = 'text';
root.append(label, field);
document.body.append(root);

// The value the host last gave, which the field shows until the user types
let given: string | undefined;
let timer: ReturnType<typeof setTimeout> | undefined;

const widget = connect(({ label: text, disabled, required: isRequired, outputs }) => {
  name.textContent = text;
  required.hidden = !isRequired;
  field.disabled = disabled;
  field.required = isRequired;
  const value = scalarOf(outputs['']);
  const next = typeof value === 'string' ? value : '';
  if (next !== given) {
    given = next;
    clearTimeout(timer);
    field.value = next;
  }
});

field.addEventListener('input', () => {
  clearTimeout(timer);
  timer = setTimeout(() => {
    if (field.value !== given) {
      given = field.value;
      widget.update({ '': wire.str(field.value) });
    }
  }, DEBOUNCE_MS);
});
