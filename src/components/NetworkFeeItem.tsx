import React from 'react';
import ListItem from '@mui/material/ListItem';
import ListItemText from '@mui/material/ListItemText';

import {LIST_ITEM_SLOTS} from '#/components/listItemSlots';

interface NetworkFeeItemProps {
  label: string;
  divider?: boolean;
}

const NetworkFeeItem: React.FC<NetworkFeeItemProps> = ({label, divider = false}) => (
  <ListItem divider={divider}>
    <ListItemText primary="Network fee" secondary={label} slotProps={LIST_ITEM_SLOTS.standard} />
  </ListItem>
);

export default NetworkFeeItem;
