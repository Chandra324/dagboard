import { t } from '@microquant/model/core/i18n/locale';
import {
  Collapse,
  List,
  ScrollArea,
  Stack,
  Text,
  UnstyledButton,
} from '@mantine/core';
import { useDisclosure } from '@mantine/hooks';

interface CommonMultiErrorNotificationProps {
  errors: string[];
}

const CommonMultiErrorNotification = ({
  errors,
}: CommonMultiErrorNotificationProps) => {
  // ** global state ** //

  // ** local state ** //
  const [opened, { toggle }] = useDisclosure(false);

  // ** local vars ** //

  // ** handlers ** //

  if (errors.length === 0) return null;

  return (
    <Stack w="100%" gap={0}>
      {/* The notification's width, however narrow the screen: an autosized area's content is
          as wide as its longest word by default, so a long brick name such as
          microquant/examples/feeds.mock.sector_returns would widen it and cut each error at the
          right. The name breaks where it must instead. */}
      <ScrollArea.Autosize
        mah={200}
        maw="100%"
        offsetScrollbars
        scrollbars="y"
        styles={{ content: { '&&&': { minWidth: 0 } } }}
      >
        <List
          spacing="xs"
          size="xs"
          c="red"
          style={{ overflowWrap: 'anywhere' }}
        >
          <List.Item mb="xs">{errors[0]}</List.Item>

          <Collapse expanded={opened}>
            {errors.slice(1).map((error, index) => (
              <List.Item key={index}>{error}</List.Item>
            ))}
          </Collapse>
        </List>
      </ScrollArea.Autosize>

      {errors.length > 1 && (
        // A button, so Enter and Space open the other errors too
        <UnstyledButton
          onClick={toggle}
          aria-expanded={opened}
          style={{ alignSelf: 'flex-start' }}
        >
          <Text component="span" size="xs">
            {opened
              ? t('Show less')
              : t(
                  '{count, plural, one {Show # more error} other {Show # more errors}}',
                  { count: errors.length - 1 }
                )}
          </Text>
        </UnstyledButton>
      )}
    </Stack>
  );
};
export default CommonMultiErrorNotification;
