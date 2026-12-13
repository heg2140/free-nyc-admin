// Navigating to any page that isn't a record closes the panel. Without this,
// a parallel slot keeps showing its last content on client-side navigation.
export default function NoPanel() {
  return null;
}
